//! Recorded games for the replay packer: the match summary of a rec, and placeholder recs
//! for games that were not played.
//!
//! A placeholder is a real rec of the set with the civilizations and map of a game that was
//! not played, a new time and lobby, no chat, and operations removed or repeated to reach a
//! size like the set's other recs (`aoe2rec-edit`). It keeps the base game's outcome, and a
//! chat message early in the game marks it ([`MARKER`]).
//!
//! The app loads the summaries when it starts and the placeholders only when it makes them,
//! so each is its own wasm module: the `summary` and `placeholders` features choose which
//! functions a build exports (`build-wasm.mjs` builds both).

use aoe2rec::summary::MatchSummary;
use aoe2rec::{ChatOperation, ChatText, Operation, Savegame};
use aoe2rec_edit::{Map, Rng};
use serde::Deserialize;
use wasm_bindgen::prelude::*;

/// Marks a placeholder rec: the start of its only chat message, after the first tick. Not a
/// trailer: Capture Age finds the duration and leaderboards from the end of the file, so the
/// end marker has to stay last.
pub const MARKER: &str = "DUMMYREC";

/// The match summary of a rec.
#[cfg_attr(feature = "summary", wasm_bindgen(js_name = parseRecSummary))]
pub fn parse_rec_summary(data: &[u8]) -> Result<MatchSummary, JsError> {
    MatchSummary::from_slice(data).map_err(|err| JsError::new(&err.to_string()))
}

/// The civilization ids a placeholder can be given.
#[cfg_attr(feature = "placeholders", wasm_bindgen(js_name = knownCivs))]
pub fn known_civs() -> Vec<i32> {
    aoe2rec_edit::known_civs().collect()
}

/// A player's civilization in a placeholder.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlayerCiv {
    /// The player's number (as in the match summary).
    pub player: u32,
    /// The civilization id.
    pub civ: i32,
}

/// The map of a placeholder.
#[derive(Debug, Clone, Deserialize)]
#[serde(tag = "kind", rename_all = "camelCase")]
pub enum PlaceholderMap {
    /// A built-in map by id.
    Builtin { id: i32 },
    /// A custom map by its file as the game names it.
    Custom { file: String },
}

/// What a placeholder is made of.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlaceholderOptions {
    pub civs: Vec<PlayerCiv>,
    pub map: Option<PlaceholderMap>,
    /// When the game was played, in Unix seconds.
    pub played_at: u32,
    /// The size of the file to aim for, in bytes.
    pub target_size: u64,
    /// Seeds the map seed, the lobby ids and which operations are removed or repeated.
    pub seed: u32,
}

/// Makes a placeholder rec from a one-chapter base rec.
pub fn make_placeholder(base: &[u8], options: &PlaceholderOptions) -> Result<Vec<u8>, String> {
    let mut save = Savegame::from_slice(base).map_err(|err| err.to_string())?;
    let mut rng = Rng::new(u64::from(options.seed));
    for PlayerCiv { player, civ } in &options.civs {
        aoe2rec_edit::set_civ(&mut save, *player, *civ).map_err(|err| err.to_string())?;
    }
    match &options.map {
        Some(PlaceholderMap::Builtin { id }) => {
            aoe2rec_edit::set_map(&mut save, &Map::Builtin(*id))
        }
        Some(PlaceholderMap::Custom { file }) => {
            aoe2rec_edit::set_map(&mut save, &Map::Custom(file.clone()))
        }
        None => {}
    }
    aoe2rec_edit::set_random_map_seed(&mut save, rng.next_u64() as u32);
    aoe2rec_edit::set_played_at(&mut save, options.played_at);
    let mut ids = [0u8; 32];
    for chunk in ids.chunks_mut(8) {
        chunk.copy_from_slice(&rng.next_u64().to_le_bytes());
    }
    let (game_id, session_id) = ids.split_at(16);
    aoe2rec_edit::set_lobby_ids(
        &mut save,
        random_guid(game_id.try_into().unwrap()),
        random_guid(session_id.try_into().unwrap()),
    );
    aoe2rec_edit::remove_chat(&mut save);
    add_marker(&mut save)?;

    let size = save.to_bytes().map_err(|err| err.to_string())?.len() as u64;
    let operations = aoe2rec_edit::operations_size(&save).map_err(|err| err.to_string())?;
    let target = options.target_size.saturating_sub(size - operations).max(1);
    aoe2rec_edit::resize_operations(&mut save, target, &mut rng).map_err(|err| err.to_string())?;
    save.to_bytes().map_err(|err| err.to_string())
}

/// Adds the [`MARKER`] chat after the first sync, from the first lobby player, shaped like the
/// game's chat. The resize keeps it: it never touches the operations before the first
/// checkpoint.
fn add_marker(save: &mut Savegame) -> Result<(), String> {
    let player = save
        .players()
        .first()
        .map_or(1, |info| info.world_player_array_index_including_gaia);
    let text = format!(
        r#"{{"player":{player},"channel":0,"message":"{MARKER}: a placeholder for a game that was not played","tauntNumber":-1,"messageAGP":"","destinationMap":1020}}"#
    );
    let operations = &mut save.chapters[0].operations;
    let first_sync = operations
        .iter()
        .position(|operation| matches!(operation, Operation::Sync { .. }))
        .ok_or("no sync to put the marker after")?;
    let chat = ChatOperation {
        channel: -1,
        text: ChatText::from(text),
    };
    operations.insert(first_sync + 1, Operation::Chat(Box::new(chat)));
    Ok(())
}

/// Random bytes as a version 4 GUID, like the lobby ids the game saves (stored with the first
/// three groups little-endian: the version is the high nibble of byte 7, the variant the
/// top bits of byte 8).
fn random_guid(mut bytes: [u8; 16]) -> [u8; 16] {
    bytes[7] = (bytes[7] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    bytes
}

/// Makes a placeholder rec from a one-chapter base rec (see [`PlaceholderOptions`]).
#[cfg_attr(feature = "placeholders", wasm_bindgen(js_name = makePlaceholder))]
pub fn make_placeholder_js(base: &[u8], options: JsValue) -> Result<Vec<u8>, JsError> {
    let options: PlaceholderOptions = serde_wasm_bindgen::from_value(options)?;
    make_placeholder(base, &options).map_err(|err| JsError::new(&err))
}

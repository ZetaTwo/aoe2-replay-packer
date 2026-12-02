use aoe2rec::summary::MatchSummary;
use replay_packer_wasm::{
    make_placeholder, PlaceholderMap, PlaceholderOptions, PlayerCiv, TRAILER,
};

/// A 64.3 rec of one chapter, from the aoe2rec checkout next to this one.
const BASE: &str = "../../aoe2rec/crates/aoe2rec/beargwyn_vs_kamlesh.aoe2record";

fn options(target_size: u64) -> PlaceholderOptions {
    PlaceholderOptions {
        civs: vec![
            PlayerCiv { player: 1, civ: 19 },
            PlayerCiv { player: 2, civ: 40 },
        ],
        map: Some(PlaceholderMap::Custom {
            file: "SUBSCRIBEDMODS:RANDOM_MAPS:TTL5 Valley v3.rms:445905_Maps:false".into(),
        }),
        played_at: 1_760_000_000,
        target_size,
        seed: 42,
    }
}

#[test]
fn it_makes_a_placeholder_like_a_real_rec() {
    let base = std::fs::read(BASE).unwrap();
    let before = MatchSummary::from_slice(&base).unwrap();
    for target in [base.len() as u64 * 2 / 3, base.len() as u64 * 3 / 2] {
        let data = make_placeholder(&base, &options(target)).unwrap();
        assert!(data.ends_with(TRAILER));
        assert!(
            data.len().abs_diff(target as usize) < base.len() / 20,
            "{target}: {}",
            data.len()
        );
        let summary = MatchSummary::from_slice(&data).unwrap();
        let civs: Vec<i32> = summary.players.iter().map(|p| p.civ).collect();
        assert_eq!(civs, [19, 40]);
        assert_eq!(summary.settings.resolved_map, 59);
        assert!(summary
            .settings
            .random_map_file
            .contains("TTL5 Valley v3.rms"));
        assert_eq!(summary.played_at, 1_760_000_000);
        assert!(summary.chat.is_empty());
        assert_ne!(summary.lobby.game_id, before.lobby.game_id);
        // version 4 GUIDs, like the game's
        for id in [&summary.lobby.game_id, &summary.lobby.game_session_id] {
            let groups: Vec<&str> = id.split('-').collect();
            assert!(groups[2].starts_with('4'), "{id}");
            assert!("89ab".contains(&groups[3][..1]), "{id}");
        }
        assert_ne!(summary.duration, before.duration);
        // the outcome is the base game's
        let resigned = |s: &MatchSummary| -> Vec<bool> {
            s.players.iter().map(|p| p.resign_time.is_some()).collect()
        };
        assert_eq!(resigned(&summary), resigned(&before));
        assert!(summary.completed);
        // the full model reads it too
        aoe2rec::Savegame::from_slice(&data).unwrap();
    }
}

#[test]
fn it_fails_on_what_it_cannot_edit() {
    let base = std::fs::read(BASE).unwrap();
    assert!(make_placeholder(&base[..base.len() / 2], &options(1_000_000)).is_err());
    let mut unknown = options(1_000_000);
    unknown.civs[0].player = 7;
    assert!(make_placeholder(&base, &unknown).is_err());
}

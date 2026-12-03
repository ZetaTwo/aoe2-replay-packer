<script setup lang="ts">
import { inject, ref, watch } from 'vue'
import type { Ref } from 'vue'
import {
  draftFetchErrorMessage,
  extractDraftId,
  fetchAoe2CmApi,
  mapImageUrl,
  parseCivDraft,
  parseMapDraft
} from '@/entities/aoe2cm'
import type { DraftErrors, Drafts, DraftSources } from '@/entities/gamemeta'
import { MatchSetType } from '@/entities/matchset'
import debounce from 'lodash.debounce'
import CivIcon from '@/components/common/CivIcon.vue'
import BaseButton from '@/components/common/BaseButton.vue'
import { aoe2cmApiKey } from '@/stores/keys'

const props = defineProps<{
  expectedGamesCount: number
  civPresets: string[] | null
  mapPresets: string[] | null
  drafts: 'both' | 'map' | 'civ' | 'none'
  boPa: MatchSetType | null
}>()

const player1 = defineModel<string>('player1', { required: true })
const player2 = defineModel<string>('player2', { required: true })
const mapsDraftURI = defineModel<string>('mapDraft', { required: true })
const civDraftURI = defineModel<string>('civDraft', { required: true })
const emit = defineEmits<{
  updateMeta: [DraftErrors, Drafts, DraftSources]
}>()

const meta: Ref<Drafts> = ref({ maps: null, civs: null })
// The drafts as fetched, for the zip
const sources: Ref<DraftSources> = ref({ maps: null, civs: null })

const errors: Ref<DraftErrors> = ref({ maps: null, civs: null })
// Loading a draft can be retried when aoe2cm.net was unavailable
const retryable = ref({ maps: false, civs: false })

const NOT_A_DRAFT_LINK = 'This is not a draft link'

const aoe2cmApi = inject(aoe2cmApiKey, fetchAoe2CmApi)

const debouncedFetchMaps = debounce(async () => {
  meta.value.maps = null
  sources.value.maps = null
  errors.value.maps = null
  retryable.value.maps = false
  const draftId = extractDraftId(mapsDraftURI.value)

  if (draftId.length <= 0) {
    // Text that has no draft ID in it, e.g. a link to the aoe2cm.net front page
    if (mapsDraftURI.value.length > 0) {
      errors.value.maps = NOT_A_DRAFT_LINK
    }
    emit('updateMeta', errors.value, meta.value, sources.value)
    return
  }

  const response = await aoe2cmApi.getDraft(draftId)
  // A newer draft was entered while this one was loading
  if (extractDraftId(mapsDraftURI.value) != draftId) {
    return
  }
  if (!response.ok) {
    errors.value.maps = draftFetchErrorMessage('Map', response.error)
    retryable.value.maps = response.error == 'unavailable'
    emit('updateMeta', errors.value, meta.value, sources.value)
    return
  }
  const result = parseMapDraft(draftId, response.value, props.mapPresets)
  if (!result.ok) {
    errors.value.maps = result.error
    emit('updateMeta', errors.value, meta.value, sources.value)
    return
  }

  meta.value = { maps: result.value, civs: meta.value.civs }
  sources.value = { maps: response.value, civs: sources.value.civs }
  emit('updateMeta', errors.value, meta.value, sources.value)
}, 300)

const debouncedFetchCivs = debounce(async () => {
  meta.value.civs = null
  sources.value.civs = null
  errors.value.civs = null
  retryable.value.civs = false

  const draftId = extractDraftId(civDraftURI.value)
  if (draftId.length <= 0) {
    if (civDraftURI.value.length > 0) {
      errors.value.civs = NOT_A_DRAFT_LINK
    }
    emit('updateMeta', errors.value, meta.value, sources.value)
    return
  }

  const response = await aoe2cmApi.getDraft(draftId)
  if (extractDraftId(civDraftURI.value) != draftId) {
    return
  }
  if (!response.ok) {
    errors.value.civs = draftFetchErrorMessage('Civ', response.error)
    retryable.value.civs = response.error == 'unavailable'
    emit('updateMeta', errors.value, meta.value, sources.value)
    return
  }

  const result = parseCivDraft(draftId, response.value, props.civPresets)
  if (!result.ok) {
    errors.value.civs = result.error
    emit('updateMeta', errors.value, meta.value, sources.value)
    return
  }

  meta.value = { maps: meta.value.maps, civs: result.value }
  sources.value = { maps: sources.value.maps, civs: response.value }
  emit('updateMeta', errors.value, meta.value, sources.value)
}, 300)

watch(mapsDraftURI, debouncedFetchMaps)
watch(civDraftURI, debouncedFetchCivs)
</script>

<template>
  <div :class="$style.panel">
    <h2 :class="$style.title">Match Info</h2>
    <div v-if="boPa != null && expectedGamesCount > 0">
      <template v-if="boPa == MatchSetType.BestOf">Best of</template>
      <template v-else>Play all</template>
      {{ expectedGamesCount }}
    </div>
    <input
      v-model="player1"
      placeholder="Player 1 Name"
      aria-label="Player 1 name"
      :class="$style.input"
      type="text"
    /><span :class="$style.vs">vs</span>
    <input
      v-model="player2"
      placeholder="Player 2 Name"
      aria-label="Player 2 name"
      :class="$style.input"
      type="text"
    />
    <template v-if="drafts != 'none'">
      <h3 :class="$style.draftsTitle">
        Drafts<template v-if="!mapPresets && !civPresets"> (optional)</template>
      </h3>
      <p :class="$style.center">Input aoe2cm.net civ/map draft ID/URL.</p>
      <div :class="$style.draftGrid">
        <div v-if="drafts == 'both' || drafts == 'map'" :class="$style.draftCell">
          <label :class="$style.fieldLabel" for="maps"> Map draft</label>
          <input
            id="maps"
            v-model="mapsDraftURI"
            :class="[$style.input, $style.inputSpacer]"
            type="text"
            placeholder="e.g. XZedf"
          />
          <p v-if="errors.maps" :class="$style.error">
            {{ errors.maps }}
            <BaseButton v-if="retryable.maps" @click="debouncedFetchMaps">Retry</BaseButton>
          </p>
          <div v-if="meta.maps" :class="$style.draftPicks">
            <p :class="$style.center">{{ meta.maps.host }} vs {{ meta.maps.guest }}</p>
            <ul :class="$style.mapList">
              <li
                v-for="(map, mapIdx) in meta.maps.pickedMaps"
                :key="mapIdx"
                :class="$style.mapItem"
              >
                <div :class="$style.mapImageWrap">
                  <img
                    :class="$style.mapImage"
                    :src="mapImageUrl(meta.maps.availableMaps[map]?.image ?? null)"
                    :alt="meta.maps.availableMaps[map]?.name ?? 'Unknown map'"
                  />
                </div>
                <div>
                  {{ meta.maps.availableMaps[map]?.name ?? 'Unknown map' }}
                </div>
              </li>
            </ul>
          </div>
        </div>
        <div v-if="drafts == 'both' || drafts == 'civ'" :class="$style.draftCell">
          <label :class="$style.fieldLabel" for="civs"> Civ draft</label>
          <input
            id="civs"
            v-model="civDraftURI"
            :class="[$style.input, $style.inputSpacer]"
            type="text"
            placeholder="e.g. vbvIP"
          />
          <p v-if="errors.civs" :class="$style.error">
            {{ errors.civs }}
            <BaseButton v-if="retryable.civs" @click="debouncedFetchCivs">Retry</BaseButton>
          </p>
          <div v-if="meta.civs" :class="$style.draftPicks">
            <p>{{ meta.civs.host }} vs {{ meta.civs.guest }}</p>
            <ul :class="$style.civList">
              <li v-for="(civ, civIdx) in meta.civs.hostCivs" :key="civIdx" :class="$style.civItem">
                <CivIcon :civ="civ.toLowerCase()" />
                {{ civ }}
              </li>
            </ul>
            <p :class="$style.civVs">vs</p>
            <ul :class="$style.civList">
              <li
                v-for="(civ, civIdx) in meta.civs.guestCivs"
                :key="civIdx"
                :class="$style.civItem"
              >
                <CivIcon :civ="civ.toLowerCase()" />
                {{ civ }}
              </li>
            </ul>
          </div>
        </div>
      </div>
    </template>
    <slot />
  </div>
</template>

<style module>
.panel {
  text-align: center;
  padding: var(--space-4);
  border: 2px solid var(--color-border-section);
  border-radius: var(--radius-lg);
  margin-top: var(--space-4);
}
.title {
  text-align: center;
  font-size: var(--font-size-2xl);
  margin-bottom: var(--space-2);
}
.input {
  padding: var(--space-2);
  border: 1px solid var(--color-border-section);
  background-color: var(--color-bg-subtle);
  border-radius: var(--radius-sm);
  color: var(--color-text-primary);
}
.input:focus-visible {
  outline: 2px solid var(--color-accent);
  outline-offset: 2px;
}
.inputSpacer {
  margin-left: var(--space-2);
}
.vs {
  margin: 0 2.5rem;
}
.draftsTitle {
  text-align: center;
  font-size: var(--font-size-xl);
  margin-top: var(--space-4);
}
.center {
  text-align: center;
}
.draftGrid {
  display: grid;
  grid-template-columns: 1fr 1fr;
}
.draftCell {
  margin-bottom: var(--space-6);
}
.fieldLabel {
  color: var(--color-text-secondary);
  font-size: var(--font-size-sm);
  font-weight: 700;
  margin-bottom: var(--space-2);
}
.error {
  color: var(--color-danger);
  font-size: var(--font-size-xs);
  font-style: italic;
}
.draftPicks {
  text-align: left;
  padding: var(--space-4) var(--space-8) 0;
}
.mapList {
  text-align: center;
  display: flex;
  width: 100%;
  flex-wrap: wrap;
  justify-content: center;
  list-style: none;
  padding: 0;
  margin: 0;
}
.mapItem {
  margin: 0 var(--space-2);
}
.mapImageWrap {
  aspect-ratio: 1 / 1;
  height: 9rem;
}
.mapImage {
  width: 100%;
  height: 100%;
}
.civList {
  padding-left: var(--space-8);
  list-style: none;
  margin: 0;
}
.civItem {
  text-transform: capitalize;
  margin-top: var(--space-2);
}
.civVs {
  padding-left: 5rem;
}
</style>

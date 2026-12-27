<script setup>
import { computed, ref } from 'vue'
import AkeDetails from './AkeDetails.vue'
import CombactSummary from './CombactSummary.vue'
import { applicationExamples, characterBrief, briefText as b } from './runtime/combact-brief.js'
import { featuredStage } from './runtime/combat-training.js'
import { gameTextHtml } from './runtime/game-text.js'
import { t } from './runtime/combact-model.js'
import { combatUrl } from './runtime/combat-sources.js'
import { operatorStats } from './runtime/buff-title.js'

const props = defineProps({ row: Object, roster: Array, tables: Object, level: Number, hidden: Boolean, issue: Function })
const emit = defineEmits(['select'])
const summary = computed(() => characterBrief(props.row, props.tables, props.level))
const training = props.row.training
const stats = operatorStats(props.tables.CharacterTable[props.row.id])
const matches = computed(() => summary.value.triggers.map(entry =>
  applicationExamples(entry.terms, props.roster || [], props.tables.SkillPatchTable, props.level, props.row.id, entry.group)))
const chosen = ref(featuredStage(training.stages))
const stage = computed(() => training.stages[chosen.value])
const joiner = window.akeI18n.t('modules.combat.prose.sentenceSpace')
const hasText = entry => entry.lines.length || entry.forms.some(form => form.lines.length || form.trigger) || entry.trigger || entry.notes.length
const automatic = computed(() => summary.value.groups.some(entry => !hasText(entry)))
const section = computed(() => summary.value.groups.filter(entry => (hasText(entry) || entry.hints.length)
  && (entry.group.skillGroupType !== 0 || entry.forms.length || entry.notes.length
    || summary.value.threads.some(thread => thread.local && thread.mentions.some(ref => ref.group === entry.group)))))
const sequence = entry => entry.steps.map(step => step.label).filter(Boolean).join(' → ')
const pick = key => emit('select', props.row.groups.find(group => group.key === key))
</script>

<template>
  <div class="combact-brief" data-ake-tab-panel>
    <div class="combact-tags" :aria-label="b('ingredients')">
      <strong v-if="stats.profession">{{ stats.profession }}</strong>
      <span v-for="tag in training.tags" :key="tag.key">{{ tag.name }}</span>
      <small v-if="stats.main && stats.secondary" class="combact-note">{{ b('attributes', stats) }}</small>
    </div>
    <p class="combact-intro" v-if="training.intro">{{ training.intro }}</p>
    <div class="combact-result" v-if="summary.triggers.length">
      <h4>{{ b('start') }}</h4>
      <div v-for="(entry, i) in summary.triggers" :key="i">
        <strong v-if="summary.triggers.length > 1">{{ entry.title }}</strong>
        <p v-if="entry.condition" class="combact-note">{{ entry.condition }}</p>
        <p>{{ entry.text }} <span class="combact-note">{{ entry.costs.join(' · ') }}</span></p>
        <AkeDetails class="combact-routes" v-for="term in matches[i]" :key="term.key"
          :title="b(term.action === 'consume' ? 'howToConsume' : 'howToApply', { term: term.name, n: term.examples.length })">
          <p v-if="term.definition">{{ term.definition }}</p>
          <p class="combact-note">{{ b('sourceHint') }}</p>
          <dl class="combact-facts">
            <div v-for="(fact, j) in term.examples" :key="j">
              <dt>
                <button v-if="fact.owner === row.id" type="button" class="combact-focus" @click="pick(fact.group.key)">
                  {{ fact.name }} · {{ fact.label }}
                </button>
                <a v-else :href="combatUrl('combact', fact.owner)">{{ fact.name }} · {{ fact.label }}</a>
              </dt>
              <dd><p v-if="fact.condition" class="combact-note">{{ fact.condition }}</p>{{ fact.line }}</dd>
            </div>
          </dl>
        </AkeDetails>
      </div>
    </div>

    <CombactSummary :row="row" :tables="tables" :level="level" :hidden="hidden" :issue="issue"
      :automatic="automatic" @select="emit('select', $event)" />

    <AkeDetails v-if="summary.focus" :title="summary.focus.title" class="combact-context" open>
      <dl class="combact-facts">
        <div v-for="(step, i) in summary.focus.steps" :key="i">
          <dt><strong>{{ b('role.' + step.role) }}</strong><br>
            <button v-if="step.group" type="button" class="combact-focus" @click="pick(step.group.key)">{{ step.label }}</button>
            <span v-else class="combact-note">{{ step.label }}</span>
          </dt>
          <dd>
            {{ step.line }}
            <p v-for="note in step.notes" :key="note" class="combact-aside">{{ note }}</p>
          </dd>
        </div>
      </dl>
    </AkeDetails>

    <section v-if="stage" class="combact-chapter combact-training">
      <h4>{{ b('playing') }}</h4>
      <div v-if="training.stages.length > 1" class="combact-jumps" role="group" :aria-label="b('change')">
        <button type="button" class="ake-ui-button ake-ui-button--secondary" v-for="(item, i) in training.stages"
          :key="i" :aria-pressed="chosen === i" :title="sequence(item)" :aria-label="b('example', { n: item.number })"
          @click="chosen = i">{{ item.number }}</button>
      </div>
      <ol class="combact-lesson" aria-live="polite">
        <li v-for="(step, i) in stage.steps" :key="i">
          <strong v-if="step.label">{{ step.label }}</strong>
          <span>{{ step.missing ? b('missingStep') : step.instruction }}</span>
          <code v-if="hidden">{{ step.refs.join(' / ') }}</code>
        </li>
      </ol>
      <p class="combact-note">{{ b('lessonHint') }}</p>
    </section>

    <h4 v-if="section.length">{{ b('opening') }}</h4>
    <article v-for="entry in section" :key="entry.group.key" class="combact-short">
      <div>
        <button type="button" class="combact-focus" @click="pick(entry.group.key)" :aria-label="b('open', { skill: entry.group.title })">
          <small>{{ entry.label }}</small><strong>{{ entry.group.title }}</strong>
        </button>
        <div class="combact-note" v-for="cost in entry.costs" :key="cost">{{ cost }}</div>
        <button class="combact-focus combact-open" type="button" @click="pick(entry.group.key)">{{ b('seeMechanic') }} →</button>
      </div>
      <div>
        <p v-if="entry.lines.length">{{ entry.lines.join(joiner) }}</p>
        <p v-else-if="!entry.forms.length && !entry.trigger" class="combact-note">{{ b('noText') }}</p>
        <p v-for="form in entry.forms" :key="form.id"><strong>{{ form.title }}</strong> {{ form.lines.join(joiner) }}</p>
        <p v-for="(note, i) in entry.notes" :key="i" class="combact-aside">{{ note }}</p>
        <div v-if="entry.hints.length" class="combact-tags">
          <span v-for="(hint, i) in entry.hints.slice(0, 4)" :key="i">{{ hint.text }}</span>
        </div>
      </div>
    </article>

    <section v-if="summary.highest.length" class="combact-chapter">
      <h4>{{ b('talents') }}</h4>
      <div v-for="entry in summary.highest" :key="entry.id" class="combact-talent">
        <strong>{{ b('talentLevel', { name: entry.label, n: entry.talent.level }) }}</strong>
        <div class="combact-copy" v-html="gameTextHtml(entry.description)"></div>
      </div>
    </section>

    <section v-if="summary.threads.length" class="combact-chapter">
      <h4>{{ b('story') }}</h4>
      <AkeDetails v-for="item in summary.threads" :key="item.key" :title="item.caption + ' · ' + item.mentions.map(ref => ref.label).join(' / ')">
        <dl class="combact-facts">
          <div v-for="(ref, j) in item.mentions" :key="j">
            <dt><button v-if="ref.group" type="button" class="combact-focus" @click="pick(ref.group.key)">{{ ref.label }}</button>
              <template v-else>{{ ref.label }}</template></dt>
            <dd><p v-for="(fact, k) in ref.details" :key="k">{{ fact.line }}</p></dd>
          </div>
        </dl>
      </AkeDetails>
    </section>

    <AkeDetails v-if="summary.upgrades.length" :title="b('upgrades')">
      <article v-for="entry in summary.upgrades" :key="entry.id" class="combact-talent">
        <strong>{{ entry.name }}</strong>
        <div v-if="entry.description" class="combact-copy" v-html="gameTextHtml(entry.description)"></div>
        <p v-else>{{ t('unavailable') }}</p>
        <code v-if="hidden">{{ entry.id }}</code>
      </article>
      <p v-if="summary.upgrades.some(item => item.description.includes('—'))" class="combact-note">{{ t('missingValues') }}</p>
    </AkeDetails>
  </div>
</template>

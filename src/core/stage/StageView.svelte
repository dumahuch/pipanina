<script lang="ts">
  import type { Snippet } from 'svelte';
  import type { Stage } from './stage.svelte';
  import Lane from './Lane.svelte';
  import Staff from './Staff.svelte';

  /** Что сказано и показано на лаке: фраза, ноты или ритм, ответы. */
  const { stage, modes }: { stage: Stage; modes?: Snippet } = $props();
  const main = $derived(stage.actions.filter((a) => a.primary && !a.edge));
  const rest = $derived(stage.actions.filter((a) => !a.primary && !a.edge && a.on === undefined));
  const choices = $derived(stage.actions.filter((a) => a.on !== undefined));
  const long = $derived(stage.big.length > 20 || !!stage.staff || !!stage.lane || !!modes);
</script>

<div class={['phrase', { long }]} aria-live="polite">
  <h1>{stage.big}</h1>
  <p>{stage.small}</p>
</div>
{#if stage.force.length}
  <div class="force" role="img" aria-label="Сила последних звуков">
    {#each stage.force as f, i (i)}<i style:transform="scaleY({Math.max(0.06, f)})"></i>{/each}
  </div>
{/if}
{#if stage.staff}<Staff view={stage.staff} />{/if}
{#if stage.lane}<Lane view={stage.lane} playhead={stage.playhead} />{/if}
{#if main.length || rest.length}
  <div class="actions">
    {#each main as a (a.label)}<button class="press" onclick={a.run}>{a.label}</button>{/each}
    {#each rest as a (a.label)}<button class="word" onclick={a.run}>{a.label}</button>{/each}
  </div>
{/if}
{#if choices.length || modes}
  <div class="words">
    {@render modes?.()}
    {#each choices as a (a.label)}<button aria-pressed={a.on} onclick={a.run}>{a.label}</button>{/each}
  </div>
{/if}

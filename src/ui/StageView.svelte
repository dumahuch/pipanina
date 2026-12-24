<script lang="ts">
  import type { Stage } from '../activity/stage.svelte';
  import Keyboard from './Keyboard.svelte';
  import Lane from './Lane.svelte';
  import Staff from './Staff.svelte';

  const { stage }: { stage: Stage } = $props();
</script>

<div class="read">
  <div aria-live="polite">
    <div class="big">{stage.big}</div>
    <p>{stage.small}</p>
  </div>
  {#if stage.force.length}
    <div class="force" role="img" aria-label="Сила последних звуков">
      {#each stage.force as f, i (i)}<i style:transform="scaleY({Math.max(0.06, f)})"></i>{/each}
      <span>сила</span>
    </div>
  {/if}
</div>
{#if stage.staff}<Staff view={stage.staff} />{/if}
{#if stage.lane}<Lane view={stage.lane} playhead={stage.playhead} />{/if}
<div class="actions">
  {#each stage.actions as a (a.label)}
    <button class={{ go: a.primary }} aria-pressed={a.on} onclick={a.run}>{a.label}</button>
  {/each}
</div>
<Keyboard lo={stage.lo} marks={stage.marks} bricks={stage.bricks} dots={stage.dots} roll={stage.roll} rollPos={stage.rollPos} names={stage.names} />

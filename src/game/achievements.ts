export interface AchievementDef {
  id: string;
  icon: string;
  title: string;
  desc: string;
  reward: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  {
    id: 'first_hit',
    icon: '🎯',
    title: 'Primer impacto',
    desc: 'Inflige daño a un rival por primera vez.',
    reward: 10,
  },
  {
    id: 'first_elim',
    icon: '💥',
    title: 'Primera sangre',
    desc: 'Consigue tu primera eliminación en una partida.',
    reward: 15,
  },
  {
    id: 'headshot',
    icon: '🎖️',
    title: 'Tiro certero',
    desc: 'Acierta un disparo crítico en la cabeza.',
    reward: 15,
  },
  {
    id: 'survivor',
    icon: '🛡️',
    title: 'Sobreviviente',
    desc: 'Llega al Top 5 de jugadores vivos en una partida.',
    reward: 20,
  },
  {
    id: 'chest_hunter',
    icon: '📦',
    title: 'Cazatesoros',
    desc: 'Abre 3 cofres en una misma partida.',
    reward: 10,
  },
  {
    id: 'builder',
    icon: '🧱',
    title: 'Arquitecto',
    desc: 'Construye 5 estructuras en combate.',
    reward: 10,
  },
  {
    id: 'lumberjack',
    icon: '🪓',
    title: 'Leñador experto',
    desc: 'Derriba un árbol completo con tu pico.',
    reward: 10,
  },
  {
    id: 'storm_runner',
    icon: '🌀',
    title: 'A salvo de la tormenta',
    desc: 'Regresa a la zona segura tras recibir daño de la tormenta.',
    reward: 10,
  },
  {
    id: 'sharpshooter',
    icon: '🔭',
    title: 'Francotirador',
    desc: 'Elimina a un oponente a más de 55 metros de distancia.',
    reward: 25,
  },
  {
    id: 'boss_slayer',
    icon: '👑',
    title: 'Cazajefes',
    desc: 'Derrota a un jefe del mapa (Lula o Muñeco de Nieve).',
    reward: 30,
  },
  {
    id: 'victory',
    icon: '🏆',
    title: 'Victoria Magistral',
    desc: 'Gana una partida de Mini Royale.',
    reward: 50,
  },
  {
    id: 'squad_up',
    icon: '🤝',
    title: 'Juego en equipo',
    desc: 'Únete a un grupo multijugador o partida online.',
    reward: 15,
  },
];

const LS_KEY = 'mr_ach_v1';

export class AchievementManager {
  private unlocked = new Set<string>();
  private queue: AchievementDef[] = [];
  private showing = false;
  private bannerEl: HTMLElement | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private onReward?: (coins: number, id: string) => void;
  private onSync?: (ids: string[]) => void;

  constructor(opts?: { onReward?: (coins: number, id: string) => void; onSync?: (ids: string[]) => void }) {
    this.onReward = opts?.onReward;
    this.onSync = opts?.onSync;
    try {
      const saved = JSON.parse(localStorage.getItem(LS_KEY) || '[]');
      if (Array.isArray(saved)) {
        saved.forEach((id) => typeof id === 'string' && this.unlocked.add(id));
      }
    } catch {
      // ignore storage failure
    }
    this.ensureStyles();
  }

  private ensureStyles() {
    if (document.getElementById('achCss')) return;
    const st = document.createElement('style');
    st.id = 'achCss';
    st.textContent = `
      #achBanner {
        position: fixed;
        top: 18px;
        left: 50%;
        transform: translate(-50%, -140px);
        opacity: 0;
        z-index: 95;
        pointer-events: none;
        display: flex;
        align-items: center;
        gap: 14px;
        min-width: min(360px, 88vw);
        max-width: min(460px, 92vw);
        padding: 12px 18px;
        border-radius: 14px;
        background: linear-gradient(135deg, rgba(16, 26, 78, 0.96), rgba(58, 22, 118, 0.96));
        border: 2px solid #ffe14a;
        box-shadow: 0 12px 34px rgba(0, 0, 0, 0.55), 0 0 22px rgba(255, 225, 74, 0.32);
        color: #fff;
        font-family: system-ui, sans-serif;
        transition: transform 0.36s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.32s ease;
      }
      #achBanner.show {
        transform: translate(-50%, 0);
        opacity: 1;
      }
      #achBanner .ach-ico {
        width: 46px;
        height: 46px;
        flex: none;
        border-radius: 11px;
        background: linear-gradient(160deg, #ffe85a, #f29d12);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 26px;
        box-shadow: 0 4px 10px rgba(0, 0, 0, 0.35);
      }
      #achBanner .ach-body {
        flex: 1;
        min-width: 0;
      }
      #achBanner .ach-tag {
        font-size: 10px;
        font-weight: 900;
        letter-spacing: 1.4px;
        color: #ffe14a;
        text-transform: uppercase;
      }
      #achBanner .ach-tit {
        font-size: 16px;
        font-weight: 900;
        margin: 1px 0 2px;
      }
      #achBanner .ach-desc {
        font-size: 12px;
        opacity: 0.88;
      }
      #achBanner .ach-rw {
        flex: none;
        background: #ffe14a;
        color: #1b1834;
        font-weight: 900;
        font-size: 13px;
        padding: 5px 10px;
        border-radius: 999px;
      }
      .ach-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
        gap: 10px;
        margin-top: 12px;
      }
      .ach-card {
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 10px 12px;
        border-radius: 10px;
        background: rgba(16, 24, 68, 0.78);
        border: 1px solid rgba(255, 255, 255, 0.16);
      }
      .ach-card.un {
        border-color: #ffe14a;
        background: linear-gradient(135deg, rgba(44, 66, 150, 0.85), rgba(88, 42, 160, 0.85));
      }
      .ach-card.lk {
        opacity: 0.56;
      }
      .ach-card i {
        font-style: normal;
        font-size: 24px;
        flex: none;
      }
      .ach-card b {
        display: block;
        font-size: 13px;
      }
      .ach-card small {
        display: block;
        font-size: 11px;
        opacity: 0.84;
      }
    `;
    document.head.appendChild(st);
  }

  private ensureBanner(): HTMLElement {
    if (this.bannerEl && document.body.contains(this.bannerEl)) return this.bannerEl;
    const el = document.createElement('div');
    el.id = 'achBanner';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = `<div class="ach-ico">🏆</div><div class="ach-body"><div class="ach-tag">LOGRO DESBLOQUEADO</div><div class="ach-tit"></div><div class="ach-desc"></div></div><div class="ach-rw"></div>`;
    document.body.appendChild(el);
    this.bannerEl = el;
    return el;
  }

  getUnlocked(): string[] {
    return Array.from(this.unlocked);
  }

  has(id: string): boolean {
    return this.unlocked.has(id);
  }

  mergeCloud(ids: string[]) {
    let changed = false;
    ids.forEach((id) => {
      if (typeof id === 'string' && !this.unlocked.has(id)) {
        this.unlocked.add(id);
        changed = true;
      }
    });
    if (changed) this.persistLocal();
  }

  private persistLocal() {
    try {
      localStorage.setItem(LS_KEY, JSON.stringify(this.getUnlocked()));
    } catch {
      // ignore
    }
  }

  unlock(id: string): boolean {
    if (this.unlocked.has(id)) return false;
    const def = ACHIEVEMENTS.find((a) => a.id === id);
    if (!def) return false;
    this.unlocked.add(id);
    this.persistLocal();
    if (this.onReward) this.onReward(def.reward, def.id);
    if (this.onSync) this.onSync(this.getUnlocked());
    this.queue.push(def);
    if (!this.showing) this.showNext();
    return true;
  }

  private playChime() {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        const start = ctx.currentTime + i * 0.075;
        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(0.11, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, start + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + 0.3);
      });
      setTimeout(() => ctx.close().catch(() => {}), 900);
    } catch {
      // ignore audio context restrictions
    }
  }

  private showNext() {
    const next = this.queue.shift();
    if (!next) {
      this.showing = false;
      return;
    }
    this.showing = true;
    const el = this.ensureBanner();
    el.querySelector('.ach-ico')!.textContent = next.icon;
    el.querySelector('.ach-tit')!.textContent = next.title;
    el.querySelector('.ach-desc')!.textContent = next.desc;
    el.querySelector('.ach-rw')!.textContent = `+${next.reward} V`;
    this.playChime();
    requestAnimationFrame(() => el.classList.add('show'));
    this.timer = setTimeout(() => {
      el.classList.remove('show');
      this.timer = setTimeout(() => this.showNext(), 380);
    }, 3400);
  }

  renderHtml(): string {
    const unlockedCount = this.unlocked.size;
    return `
      <h3 class="sc">LOGROS (${unlockedCount} / ${ACHIEVEMENTS.length})</h3>
      <div class="ach-grid">
        ${ACHIEVEMENTS.map((a) => {
          const ok = this.unlocked.has(a.id);
          return `<div class="ach-card ${ok ? 'un' : 'lk'}"><i>${a.icon}</i><div><b>${a.title} ${ok ? '✔' : ''}</b><small>${a.desc} · +${a.reward} V</small></div></div>`;
        }).join('')}
      </div>
    `;
  }

  dispose() {
    if (this.timer) clearTimeout(this.timer);
    if (this.bannerEl && this.bannerEl.parentNode) {
      this.bannerEl.parentNode.removeChild(this.bannerEl);
    }
  }
}

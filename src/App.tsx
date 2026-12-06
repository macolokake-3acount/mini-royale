/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect } from 'react';
import './game/game.css';
import { startMiniRoyale } from './game/miniRoyaleEngine';

export default function App() {
  useEffect(() => {
    return startMiniRoyale();
  }, []);

  return (
    <>
      <div id="vig" />
      <div className="h" id="kf" />
      <div className="h" id="elim" />
      <div className="h" id="tl" />
      <div className="h" id="tr">
        60 FPS · res 100%
      </div>
      <div className="h" id="bl" />
      <div className="h" id="br" />
      <div className="h" id="cx">
        +
      </div>
      <div className="h" id="hb" />
      <div className="h" id="toast" />
      <div className="h" id="hm">
        ✕
      </div>
      <div
        id="hit"
        style={{
          position: 'fixed',
          inset: 0,
          background: 'radial-gradient(transparent 50%,#f00a)',
          opacity: 0,
          pointerEvents: 'none',
          zIndex: 1,
        }}
      />
      <canvas id="mp" width={600} height={600} />
      <div id="rdy">✔ LISTO</div>
      <div className="slotp" id="sl1">
        +<br />
        Invitar
        <br />
        amigo
      </div>
      <div className="slotp" id="sl2">
        +<br />
        Invitar
        <br />
        amigo
      </div>
      <div
        id="help"
        style={{
          display: 'none',
          position: 'fixed',
          inset: 0,
          margin: 'auto',
          width: 'min(520px,90vw)',
          height: 'fit-content',
          background: '#101540ee',
          borderRadius: '12px',
          padding: '18px',
          zIndex: 6,
          lineHeight: 1.7,
        }}
      >
        <b>CONTROLES</b>
        <br />
        WASD mover · Shift correr · C agacharse · Espacio saltar/planear · Ratón apuntar · Clic
        disparar o golpear · Clic derecho apuntar con mira · R recargar · 0/Q pico (empiezas solo
        con él) · rueda del ratón cambia de arma · B rueda de gestos (1-6) · Esc pausa · 1-5 huecos
        de armas y curas (con una cura en la mano, mantén el clic) · en la sala, B abre los bailes ·
        E abre cofres o recoge botín · al abrir, E coge el arma y F la deja · G muestra la
        construcción, 1-3 elige pieza y clic la coloca (10 madera), G otra vez para salir · golpea
        árboles con el pico para recoger madera · M/Tab mapa grande · V primera/tercera persona
      </div>
      <div id="nav">
        <span className="kb">L1</span>
        <b style={{ fontSize: '18px', margin: '0 18px 0 6px', alignSelf: 'center' }}>
          MINI ROYALE
        </b>
        <button type="button" data-t="play" className="on">
          JUGAR
        </button>
        <button type="button" data-t="lock">
          TAQUILLA
        </button>
        <button type="button" data-t="shop">
          TIENDA
        </button>
        <button type="button" data-t="cus">
          CREAR
        </button>
        <button type="button" data-t="mis">
          MISIONES<i id="mbd" />
        </button>
        <button type="button" data-t="pase">
          PASE<i id="pbd" />
        </button>
        <span id="pv" title="Abrir inventario de armas" style={{ cursor: 'pointer' }}>
          <i className="vb">V</i> 80
        </span>
        <span className="kb">R1</span>
        <button type="button" id="hp">
          ?
        </button>
      </div>
      <div id="pn" />
      <button type="button" id="danceBtn">
        Bailar
      </button>
      <div id="dz" />
      <div id="scope" />
      <button type="button" id="accountBtn">
        Cuenta
      </button>
      <button type="button" id="friendsBtn">
        Amigos
      </button>
      <button type="button" id="serverBtn">
        Crear sala
      </button>
      <div id="aimDot" />
      <button id="musicBtn" style={{ display: 'none' }} type="button">
        Música
      </button>
      <input
        id="musicFile"
        type="file"
        accept="audio/*,.mp3,.ogg,.wav,.m4a"
        multiple
        hidden
      />
      <div id="musicPanel">
        <h2>MÚSICA</h2>
        <p className="muted" id="musicHint" />
        <div id="musicList" className="mus" />
        <label className="mvol">
          🔊 Volumen <input id="mvolP" type="range" min={0} max={100} defaultValue={50} />
        </label>
        <br />
        <button className="uiBtn" id="musicUp" type="button">
          ＋ Subir mi MP3
        </button>
        <button className="uiBtn alt" id="musicClose" type="button">
          Cerrar
        </button>
        <p className="muted">
          Tus MP3 se guardan en este navegador (no se suben a ningún servidor).
        </p>
      </div>
      <div id="accountPanel">
        <h2>CUENTA MINI ROYALE</h2>
        <div id="accountState" />
        <button type="button" className="uiBtn" id="accGoogle">
          Iniciar sesión con Google
        </button>
        <button type="button" className="uiBtn alt" id="accLogout" style={{ display: 'none' }}>
          Cerrar sesión
        </button>
        <label htmlFor="accName">Nombre de jugador</label>
        <input id="accName" maxLength={18} placeholder="Tu nombre" />
        <button type="button" className="uiBtn" id="accSaveName">
          Guardar nombre
        </button>
        <p className="muted" id="accHint">
          Inicia sesión con Google para guardar en la nube tu perfil, ID único (MR-XXXXXX),
          monedas, taquilla, pase de batalla, amigos y logros.
        </p>
        <button type="button" className="uiBtn alt" id="accClose">
          Cerrar
        </button>
      </div>
      <div id="friendsPanel">
        <h2>AMIGOS Y GRUPO</h2>
        <div className="muted">
          Tu ID de jugador: <b id="myFriendId">MR-000000</b>
        </div>
        <div className="muted" style={{ marginTop: 4 }}>
          Sala actual: <b id="partyRoomCode">MR-00000</b>
        </div>
        <div id="roomState" className="muted" style={{ marginTop: 4 }} />
        <div id="incomingInvites" />
        <hr />
        <label htmlFor="friendId">Buscar amigo por ID</label>
        <div className="roomJoinRow">
          <input id="friendId" placeholder="Ej. MR-123456" />
          <button type="button" className="uiBtn" id="friendSearch">
            Buscar
          </button>
        </div>
        <div id="friendResult" />
        <div id="friendsList" />
        <hr />
        <label htmlFor="joinRoomCode">Unirse a sala privada por código</label>
        <div className="roomJoinRow">
          <input id="joinRoomCode" placeholder="Ej. MR-AB12C" />
          <button type="button" className="uiBtn" id="joinRoomBtn">
            Unirse
          </button>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
          <button type="button" className="uiBtn alt" id="leavePartyBtn" style={{ display: 'none' }}>
            Salir del grupo
          </button>
          <button type="button" className="uiBtn alt" id="friendsClose">
            Cerrar
          </button>
        </div>
      </div>
      <div id="arsenalPanel">
        <h2>ARMAS Y RAREZAS</h2>
        <div id="arsenalList" />
        <button type="button" className="uiBtn alt" id="arsenalClose">
          Cerrar
        </button>
      </div>
      <div id="mode">
        <div>
          Modo:{' '}
          <button type="button" className="mb on" data-m="solo">
            Solitario
          </button>
          <button type="button" className="mb" data-m="duo">
            Dúos (compañero IA)
          </button>
          <button type="button" className="mb" data-m="prac">
            Práctica
          </button>
        </div>
        <div>
          Bots: <input id="nb" type="range" min={4} max={60} defaultValue={30} /> <b id="nbv">30</b>
        </div>
      </div>
      <button type="button" id="go">
        JUGAR
      </button>
      <div id="ov" style={{ display: 'none' }}>
        <h1 id="t">MINI ROYALE</h1>
        <p id="m" />
      </div>
      <button
        id="roomMenuBtn"
        type="button"
        aria-label="Abrir menú de sala"
        aria-controls="roomMenu"
        aria-expanded="false"
      >
        <span />
        <span />
        <span />
      </button>
      <div id="roomMenu" hidden aria-label="Opciones de la sala">
        <button type="button" data-room-action="serverBtn">
          Crear sala
        </button>
        <button type="button" data-room-action="friendsBtn">
          Amigos
        </button>
        <button type="button" data-room-action="accountBtn">
          Cuenta
        </button>
        <button type="button" data-room-action="musicBtn">
          Música
        </button>
        <div className="gfx-box">
          <span className="gfx-lbl">Gráficos</span>
          <div className="gfx-tabs">
            <button type="button" data-gfx="ultra">
              Ultra
            </button>
            <button type="button" data-gfx="balanced">
              Medio
            </button>
            <button type="button" data-gfx="perf">
              Bajo
            </button>
          </div>
        </div>
      </div>
      <div id="ps">
        <h3>MENÚ · PAUSA</h3>
        <button type="button" id="pr">
          REANUDAR
        </button>
        <button type="button" id="pc">
          CONTROLES
        </button>
        <button type="button" id="pm">
          MÚSICA
        </button>
        <div className="gfx-box">
          <span className="gfx-lbl">Gráficos</span>
          <div className="gfx-tabs">
            <button type="button" data-gfx="ultra">
              Ultra
            </button>
            <button type="button" data-gfx="balanced">
              Medio
            </button>
            <button type="button" data-gfx="perf">
              Bajo
            </button>
          </div>
        </div>
        <button type="button" id="pe" className="ex">
          VOLVER A LA SALA
        </button>
      </div>
      <div id="ew" />
      <div id="lkn" />
      <div id="bossbar" role="status" aria-live="polite" hidden>
        <div className="bbh">
          <b>LULA</b>
          <small>Jefa de la ciudad</small>
          <span id="bbn">350 | 350</span>
        </div>
        <div className="bbt">
          <i id="bbf" />
        </div>
      </div>
    </>
  );
}

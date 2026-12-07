/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useEffect } from 'react';
import './game/game.css';
import { startMiniRoyale } from './game/miniRoyaleEngine';

export default function App() {
  useEffect(() => {
    try {
      return startMiniRoyale();
    } catch (err) {
      const show = (window as unknown as { __mrShowFatalError?: (t: string, d: string) => void }).__mrShowFatalError;
      if (show) {
        show('No se pudo inicializar el motor del juego', err instanceof Error ? `${err.message}\n${err.stack || ''}` : String(err));
      }
      return undefined;
    }
  }, []);

  return (
    <>
      <div id="ldr" className="on" role="status" aria-live="polite">
        <img
          src="/assets/aistudio/Gemini_Generated_Image_wfpuypwfpuypwfpu__1__0eefccab.jpg"
          alt="Mini Royale"
          referrerPolicy="no-referrer"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
        <div className="ldr-scrim" />
        <div className="ldr-box">
          <div className="ldr-kicker">MINI ROYALE · BATTLE ROYALE</div>
          <h2 id="ldrTxt">CARGANDO MINI ROYALE...</h2>
          <div className="ldr-track">
            <i id="ldrBar" />
          </div>
          <p id="ldrSub">Preparando isla, texturas y conexión multijugador...</p>
        </div>
      </div>

      <div id="vig" />
      <div className="h" id="kf" />
      <div className="h" id="elim" />
      <div className="h" id="tl" />
      <div className="h" id="tr">
        60 FPS · res 100%
      </div>
      <div id="inputBadge" title="Dispositivo de entrada activo">
        ⌨️ Teclado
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

      <div id="touchHud" aria-label="Controles táctiles">
        <button type="button" id="tPause" className="tc-top tc-pause" aria-label="Pausa">
          ||
        </button>
        <div className="tc-left-actions">
          <button type="button" id="tBuild" className="tc-ico" title="Construcción">
            🧱
          </button>
          <button type="button" id="tEmote" className="tc-ico" title="Gestos">
            💃
          </button>
          <button type="button" id="tView" className="tc-ico" title="Cambiar vista">
            👁
          </button>
          <button type="button" id="tInv" className="tc-ico" title="Inventario">
            🎒
          </button>
          <button type="button" id="tPing" className="tc-ico" title="Marcar">
            📍
          </button>
        </div>

        <div id="touchBuildRow" className="tc-build-row">
          <button type="button" id="tMat" className="tc-pill">
            🪵 Madera
          </button>
          <button type="button" id="tRot" className="tc-pill">
            ↻ Rotar
          </button>
          <button type="button" id="tEdit" className="tc-pill">
            ▦ Editar
          </button>
          <button type="button" id="tRep" className="tc-pill">
            🔧 Reparar
          </button>
        </div>

        <div id="touchJoy" className="tc-joy">
          <div id="touchKnob" className="tc-knob" />
        </div>

        <div className="tc-right-cluster">
          <div className="tc-row-top">
            <button type="button" id="tDrop" className="tc-act sm">
              <span>🗑</span>
              <small>SOLTAR</small>
            </button>
            <button type="button" id="tUse" className="tc-act sm">
              <span>✋</span>
              <small>USAR</small>
            </button>
            <button type="button" id="tAim" className="tc-act sm">
              <span>🎯</span>
              <small>APUNTAR</small>
            </button>
            <button type="button" id="tFire" className="tc-act fire">
              <span>🔫</span>
              <small>DISPARO</small>
            </button>
          </div>
          <div className="tc-row-bot">
            <button type="button" id="tReload" className="tc-act sm">
              <span>🔄</span>
              <small>RECARGAR</small>
            </button>
            <button type="button" id="tCrouch" className="tc-act sm">
              <span>↓</span>
              <small>AGACHAR</small>
            </button>
            <button type="button" id="tJump" className="tc-act md">
              <span>↑</span>
              <small>SALTO</small>
            </button>
          </div>
        </div>
      </div>

      <div id="invPanel" role="dialog" aria-label="Inventario de partida">
        <div className="inv-hd">
          <h2>INVENTARIO DE PARTIDA</h2>
          <button type="button" className="uiBtn alt" id="invClose">
            Cerrar
          </button>
        </div>
        <div id="invMats" className="inv-mats" />
        <div id="invSlots" className="inv-slots" />
        <p className="muted" style={{ marginTop: 8 }}>
          Mando: Cruceta Arriba abrir/cerrar · Izq/Der elegir · ZR equipar · X soltar · B cerrar.
        </p>
      </div>

      <div id="editOverlay" role="dialog" aria-label="Editar estructura">
        <h3>EDITAR ESTRUCTURA</h3>
        <div className="edit-grid" id="editGrid">
          {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((idx) => (
            <button key={idx} type="button" className="edit-cell on" data-ec={idx}>
              ■
            </button>
          ))}
        </div>
        <div className="edit-btns">
          <button type="button" className="uiBtn" id="editConfirm">
            Confirmar (A)
          </button>
          <button type="button" className="uiBtn alt" id="editReset">
            Restablecer
          </button>
          <button type="button" className="uiBtn alt" id="editCancel">
            Cancelar (B)
          </button>
        </div>
        <p className="muted">Cruceta / ratón mueve · ZR / clic alterna cuadro · A confirma</p>
      </div>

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
      <div id="help" style={{ display: 'none' }}>
        <div className="help-hd">
          <b>CONTROLES Y DISPOSITIVO</b>
          <button type="button" className="uiBtn alt" id="helpClose">
            Cerrar
          </button>
        </div>
        <div className="gfx-box" style={{ marginBottom: 10 }}>
          <span className="gfx-lbl">Modo de entrada</span>
          <div className="gfx-tabs">
            <button type="button" data-input-pref="auto">
              Auto
            </button>
            <button type="button" data-input-pref="keyboard">
              Teclado
            </button>
            <button type="button" data-input-pref="touch">
              Táctil
            </button>
            <button type="button" data-input-pref="gamepad">
              Mando
            </button>
          </div>
          <div className="gfx-tabs" style={{ marginTop: 4 }}>
            <button type="button" data-pad-layout="switch">
              Mando Switch (B abajo / A der.)
            </button>
            <button type="button" data-pad-layout="xbox">
              Mando Estándar (A abajo / B der.)
            </button>
          </div>
          <span className="gfx-lbl" style={{ marginTop: 8, display: 'block' }}>
            Modo visual (navegadores limitados / Switch)
          </span>
          <div className="gfx-tabs">
            <button type="button" data-rmode="auto">
              Auto
            </button>
            <button type="button" data-rmode="c3d">
              3D Ligero
            </button>
            <button type="button" data-rmode="c2d">
              2D Aéreo
            </button>
          </div>
        </div>
        <div className="help-cols">
          <div>
            <b>⌨️ Teclado y Ratón</b>
            <p>
              WASD mover · Shift esprintar · C agachar/deslizar · Espacio saltar/trepar/planear ·
              Clic disparar/picar · Clic dcho apuntar · R recargar · Q/0 pico · 1-5 huecos · E usar
              cofre/botín/vehículo · F soltar/dejar · G construir (1 pared, 2 suelo, 3 rampa, 4
              tejado) · Z cambiar material · T rotar · U reparar · H editar · I inventario · B gestos
              · N marcar · M/Tab mapa · V cámara · Esc pausa.
            </p>
          </div>
          <div>
            <b>🎮 Mando (Constructor Pro)</b>
            <p>
              Stick L mover · L3 esprintar · Stick R cámara · R3 agachar/deslizar (combate) o
              rotar/mantener reparar (construcción) · B saltar/trepar · ZR disparar / pared · ZL
              apuntar / escalera · L/R cambiar arma o tejado/suelo · X pico · Y usar/recargar · A
              construir / mantener editar · Arriba inventario · Abajo gestos · Izquierda material ·
              Derecha marcar · (-) mapa · (+) pausa.
            </p>
          </div>
          <div>
            <b>📱 Modo Táctil</b>
            <p>
              Joystick izquierdo para moverte (empuja al máximo para esprintar) · desliza en la zona
              derecha para apuntar · botones de Disparo, Apuntar, Usar, Soltar, Recargar, Agachar y
              Salto · toca los huecos abajo para cambiar de arma o pieza de construcción.
            </p>
          </div>
        </div>
      </div>
      <div id="nav">
        <span className="kb">L</span>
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
        <span className="kb">R</span>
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
          <span className="gfx-lbl">Entrada</span>
          <div className="gfx-tabs">
            <button type="button" data-input-pref="auto">
              Auto
            </button>
            <button type="button" data-input-pref="keyboard">
              Tecla
            </button>
            <button type="button" data-input-pref="touch">
              Táctil
            </button>
            <button type="button" data-input-pref="gamepad">
              Mando
            </button>
          </div>
        </div>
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
        <div className="gfx-box">
          <span className="gfx-lbl">Motor 3D/2D</span>
          <div className="gfx-tabs">
            <button type="button" data-rmode="auto">
              Auto
            </button>
            <button type="button" data-rmode="c3d">
              3D Ligero
            </button>
            <button type="button" data-rmode="c2d">
              2D Aéreo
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
          <span className="gfx-lbl">Entrada</span>
          <div className="gfx-tabs">
            <button type="button" data-input-pref="auto">
              Auto
            </button>
            <button type="button" data-input-pref="keyboard">
              Tecla
            </button>
            <button type="button" data-input-pref="touch">
              Táctil
            </button>
            <button type="button" data-input-pref="gamepad">
              Mando
            </button>
          </div>
        </div>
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
        <div className="gfx-box">
          <span className="gfx-lbl">Motor 3D/2D</span>
          <div className="gfx-tabs">
            <button type="button" data-rmode="auto">
              Auto
            </button>
            <button type="button" data-rmode="c3d">
              3D Ligero
            </button>
            <button type="button" data-rmode="c2d">
              2D Aéreo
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

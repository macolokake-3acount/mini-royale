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
      <div className="h" id="busBanner" hidden />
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
      <div id="modeDiscovery" hidden role="dialog" aria-label="Elegir modo de juego">
        <div className="md-layout">
          <div className="md-main">
            <div className="md-header">
              <div>
                <div className="md-kicker">DESCUBRIR · MINI ROYALE</div>
                <h2>ELIGE TU MODO DE JUEGO</h2>
              </div>
              <button type="button" id="modeClose" className="md-x" aria-label="Cerrar">
                ✕
              </button>
            </div>
            <div className="md-sec-title">DESTACADOS DE MINI ROYALE</div>
            <div className="md-grid" id="modeGrid">
              <button type="button" className="md-card mb on" data-m="solo">
                <img
                  src="/assets/aistudio/Gemini_Generated_Image_wfpuypwfpuypwfpu__1__0eefccab.jpg"
                  alt="Battle Royale Solitario"
                />
                <div className="md-card-grad" />
                <span className="md-badge">BATTLE ROYALE</span>
                <div className="md-card-meta">
                  <b>SOLITARIO</b>
                  <small>1 JUGADOR · ISLA COMPLETA</small>
                </div>
              </button>

              <button type="button" className="md-card mb" data-m="duo">
                <img
                  src="/assets/aistudio/Gemini_Generated_Image_tkzis9tkzis9tkzi_c3272266.jpeg"
                  alt="Battle Royale Dúos"
                />
                <div className="md-card-grad" />
                <span className="md-badge">BATTLE ROYALE</span>
                <div className="md-card-meta">
                  <b>DÚOS</b>
                  <small>2 JUGADORES · COMPAÑERO IA O AMIGO</small>
                </div>
              </button>

              <button type="button" className="md-card mb triad" data-m="triad">
                <img
                  id="triadCardImg"
                  src="/assets/aistudio/Gemini_Generated_Image_wfpuypwfpuypwfpu__1__0eefccab.jpg"
                  alt="Arena Tríada FFA 3 Jugadores"
                />
                <div className="md-card-grad" />
                <span className="md-badge hot">NUEVO · COLISEO FFA</span>
                <div className="md-card-meta">
                  <b>ARENA TRÍADA</b>
                  <small>3 JUGADORES · TODOS CONTRA TODOS</small>
                </div>
              </button>

              <button type="button" className="md-card mb" data-m="city">
                <img
                  id="cityCardImg"
                  src="/assets/aistudio/Gemini_Generated_Image_wfpuypwfpuypwfpu__1__0eefccab.jpg"
                  alt="Ciudad Táctica con campo alrededor"
                  style={{ objectPosition: '50% 32%', filter: 'saturate(1.2) contrast(1.08)' }}
                />
                <div className="md-card-grad" />
                <span className="md-badge hot">CIUDAD + CAMPO</span>
                <div className="md-card-meta">
                  <b>CIUDAD TÁCTICA</b>
                  <small>SOLO CIUDAD · ARSENAL LEGENDARIO</small>
                </div>
              </button>
            </div>
          </div>

          <aside className="md-side">
            <div className="md-side-kicker" id="modeDetailTag">
              BATTLE ROYALE
            </div>
            <h3 id="modeDetailTitle">SOLITARIO</h3>
            <p id="modeDetailDesc">
              Salta del autobús de batalla sobre la isla completa, busca cofres y armas, construye coberturas y sobrevive a la tormenta hasta ser el último en pie.
            </p>
            <div className="md-specs" id="modeTriadInfo" hidden>
              <span>⚡ 3 Jugadores FFA (o Bots)</span>
              <span>🏠 3 Casas base con armería interior</span>
              <span>🎯 Paredes con armas + Sifón 100/100</span>
              <span>🏆 Meta: 20 eliminaciones o 8 min</span>
            </div>
            <div className="md-specs" id="modeCityInfo" hidden>
              <span>🏙️ Solo Ciudad Lula + campo alrededor</span>
              <span>🧱 Paredes invisibles en los bordes</span>
              <span>🟡 Escopeta, Subfusil, Fusil y Franco Legendarios</span>
              <span>🧪 Poción de escudo ilimitada (∞)</span>
            </div>
            <div className="md-bots" id="modePrivacyRow" hidden>
              <div className="md-bots-hd">
                <span>Acceso a la partida</span>
                <b id="modePrivVal">PÚBLICA</b>
              </div>
              <div className="md-toggle-row">
                <button type="button" className="md-toggle on" data-mode-priv="0">
                  Pública (Con Bots)
                </button>
                <button type="button" className="md-toggle" data-mode-priv="1">
                  Privada · Solo amigos
                </button>
              </div>
              <div className="md-priv-room" id="modePrivRoomBox" hidden>
                <div className="md-priv-code-row">
                  <span>Sala: <b id="modePrivCode">MR-00000</b></span>
                  <small id="modePrivHint">Comparte el código o invita</small>
                </div>
                <div className="md-toggle-row">
                  <button type="button" className="md-toggle" id="modePrivCreateBtn">
                    Crear sala
                  </button>
                  <button type="button" className="md-toggle" id="modePrivInviteBtn">
                    Invitar amigo
                  </button>
                </div>
              </div>
            </div>
            <div className="md-bots" id="modeStormRow" hidden>
              <div className="md-bots-hd">
                <span>Tormenta</span>
                <b id="cityStormVal">ACTIVADA</b>
              </div>
              <div className="md-toggle-row">
                <button type="button" className="md-toggle on" data-city-storm="1">
                  Con Tormenta
                </button>
                <button type="button" className="md-toggle" data-city-storm="0">
                  Sin Tormenta
                </button>
              </div>
            </div>
            <div className="md-bots" id="modeBotsRow">
              <div className="md-bots-hd">
                <span>Rellenar con Bots</span>
                <b id="nbv">30</b>
              </div>
              <input id="nb" type="range" min={10} max={30} defaultValue={30} />
            </div>
            <div className="md-actions">
              <button type="button" id="modeAccept" className="md-accept">
                ACEPTAR
              </button>
              <button type="button" id="modeCancel" className="md-cancel">
                CANCELAR
              </button>
            </div>
          </aside>
        </div>
      </div>
      <div id="lobbyPlayCard">
        <div className="lpc-box">
          <div className="lpc-title" id="modeTitle">SOLITARIO</div>
          <div className="lpc-sub" id="modeSub">30 BOTS · COMPLETAR</div>
          <button type="button" id="modeChangeBtn">
            CAMBIAR
          </button>
        </div>
        <button type="button" id="go">
          ¡JUGAR!
        </button>
      </div>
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
        <button type="button" data-room-action="settingsTriggerBtn">
          ⚙ Ajustes
        </button>
      </div>
      <button type="button" id="settingsTriggerBtn" style={{ display: 'none' }} aria-hidden="true" />
      <div id="settingsPanel" style={{ display: 'none' }} role="dialog" aria-label="Ajustes">
        <div className="stg-top">
          <button type="button" className="stg-tab on" data-stg-tab="video">
            <span>🖥</span>
            <small>VÍDEO</small>
          </button>
          <button type="button" className="stg-tab" data-stg-tab="audio">
            <span>🔊</span>
            <small>AUDIO</small>
          </button>
          <button type="button" className="stg-tab" data-stg-tab="input">
            <span>🎮</span>
            <small>MANDO</small>
          </button>
        </div>
        <div className="stg-body">
          <div className="stg-left" id="stgLeft" />
          <div className="stg-sep" />
          <div className="stg-right">
            <h4 id="stgDescTitle" />
            <p id="stgDescBody" />
            <div className="stg-opts" id="stgOptionsList" />
          </div>
        </div>
        <div className="stg-foot">
          <button type="button" className="stg-btn" id="stgReset">
            RESTAURAR
          </button>
          <button type="button" className="stg-btn pri" id="stgClose">
            VOLVER
          </button>
        </div>
      </div>
      <div id="ps">
        <h3>MENÚ · PAUSA</h3>
        <button type="button" id="pr">
          REANUDAR
        </button>
        <button type="button" id="psSettings">
          ⚙ AJUSTES
        </button>
        <button type="button" id="pc">
          CONTROLES
        </button>
        <button type="button" id="pm">
          MÚSICA
        </button>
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

      <div id="triadHud" hidden aria-live="polite">
        <div className="th-bar">
          <div className="th-goal">META 20</div>
          <div className="th-scores" id="triadScores" />
          <div className="th-timer" id="triadTimer">
            08:00
          </div>
        </div>
      </div>
      <div id="triadBanner" hidden />

      <div id="triadLoadoutPanel" hidden role="dialog" aria-label="Armería de Base Tríada">
        <div className="tl-card">
          <div className="tl-hd">
            <div>
              <div className="tl-kicker">BASE SEGURA · ARMERÍA GRATUITA</div>
              <h2>EQUIPA TU LOADOUT</h2>
            </div>
            <button type="button" className="uiBtn alt" id="triadLoadoutClose">
              Listo (Esc / B)
            </button>
          </div>
          <div className="tl-slot-row" id="triadSlotBar" />
          <div className="tl-cats" id="triadWeaponCatalog" />
          <p className="muted" style={{ margin: '10px 0 0' }}>
            Elige primero el hueco (1-5) arriba y luego pulsa cualquier arma o especial. Munición y materiales infinitos.
          </p>
        </div>
      </div>

      <div id="triadEnd" hidden role="dialog" aria-label="Resultado Arena Tríada">
        <div className="te-card">
          <div className="te-kicker">ARENA TRÍADA · FFA 3 JUGADORES</div>
          <h2 id="triadEndTitle">¡VICTORIA EN LA ARENA!</h2>
          <p id="triadEndSub" />
          <div id="triadEndBoard" className="te-board" />
          <div className="te-btns">
            <button type="button" className="md-accept" id="triadReplayBtn">
              JUGAR DE NUEVO
            </button>
            <button type="button" className="md-cancel" id="triadLobbyBtn">
              VOLVER A LA SALA
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

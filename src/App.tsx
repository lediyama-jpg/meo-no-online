import { useEffect, useState } from 'react';
import { GameTableScreen } from './components/GameTableScreen';
import { LobbyScreen } from './components/LobbyScreen';
import { RulesModal } from './components/modals/RulesModal';
import { preloadCardImages } from './config/cardAssets';
import { useGameController } from './hooks/useGameController';

export function App() {
  const {
    view,
    inRoom,
    connectionStatus,
    roomError,
    isBusy,
    inviteRoomCode,
    resumableSession,
    anim,
    turnSecondsLeft,
    isMuted,
    toggleMute,
    activeEmotes,
    stealHover,
    actions,
  } = useGameController();
  const [rulesOpen, setRulesOpen] = useState(false);

  useEffect(() => {
    preloadCardImages();
  }, []);

  return (
    <>
      {view.phase === 'lobby' ? (
        <LobbyScreen
          view={view}
          inRoom={inRoom}
          connectionStatus={connectionStatus}
          roomError={roomError}
          isBusy={isBusy}
          inviteRoomCode={inviteRoomCode}
          resumableSession={resumableSession}
          onClearError={actions.clearError}
          onReconnectSaved={actions.reconnectSavedRoom}
          onDismissResumable={actions.dismissResumableSession}
          onUpdateProfile={actions.updateProfile}
          onCreateRoom={actions.createRoom}
          onJoinRoom={actions.joinRoom}
          onLeaveRoom={actions.leaveRoom}
          onAddBot={actions.addBot}
          onRemovePlayer={actions.removePlayer}
          onUpdateSettings={actions.updateSettings}
          onStartGame={actions.startGame}
          onOpenRules={() => setRulesOpen(true)}
        />
      ) : (
        <GameTableScreen
          view={view}
          anim={anim}
          connectionStatus={connectionStatus}
          turnSecondsLeft={turnSecondsLeft}
          isMuted={isMuted}
          activeEmotes={activeEmotes}
          stealHover={stealHover}
          onToggleMute={toggleMute}
          onOpenRules={() => setRulesOpen(true)}
          onPlayCards={actions.playCards}
          onMarkCardsPreStaged={actions.markCardsPreStaged}
          onFlyComboToDiscard={actions.flyComboToDiscard}
          onFlyComboBackToHand={actions.flyComboBackToHand}
          onSendStealHover={actions.sendStealHover}
          onDrawCard={actions.drawCard}
          onPlayNope={actions.playNope}
          onPassNope={actions.passNope}
          onConfirmInsertCard={actions.confirmInsertCard}
          onConfirmSeeFuture={actions.confirmSeeFuture}
          onConfirmAlterFuture={actions.confirmAlterFuture}
          onConfirmShareArrange={actions.confirmShareArrange}
          onConfirmShareView={actions.confirmShareView}
          onConfirmGiveCard={actions.confirmGiveCard}
          onConfirmStealCard={actions.confirmStealCard}
          onConfirmNameCard={actions.confirmNameCard}
          onPlayAgain={actions.playAgain}
          onReturnToLobby={actions.returnToLobby}
          onLeaveRoom={actions.leaveRoom}
          onSendEmote={actions.sendEmote}
        />
      )}

      {rulesOpen && <RulesModal onClose={() => setRulesOpen(false)} />}
    </>
  );
}

export default App;

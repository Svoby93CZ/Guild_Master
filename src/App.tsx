import GuildMaster from './components/GuildMaster';
import { GameProvider } from './components/GameContext';
import { FeedbackProvider } from './components/ui/Feedback';
import { useGameEngine } from './hooks/useGameEngine';

export default function App() {
  // Žádný globální časovač pro překreslování: postup výprav si tiká
  // `QuestProgress` sám a herní smyčka mění stav jen jednou za vteřinu.
  const engine = useGameEngine();

  return (
    <div className="@container relative w-full h-dvh overflow-hidden bg-[#0f172a]">
      <GameProvider value={engine}>
        <FeedbackProvider>
          <GuildMaster />
        </FeedbackProvider>
      </GameProvider>
    </div>
  );
}

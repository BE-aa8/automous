import { useEffect, useRef } from 'react';
import Phaser from 'phaser';
import { LibraryScene } from '../game/scenes/LibraryScene';

/** Mounts the Phaser world behind the React interface. */
export function GameCanvas() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ref.current) return;
    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: ref.current,
      pixelArt: true,
      roundPixels: true,
      backgroundColor: '#2b1b17',
      scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' },
      audio: { noAudio: true },
      banner: false,
      scene: [LibraryScene],
    });
    return () => game.destroy(true);
  }, []);
  return <div className="game-canvas" ref={ref} aria-hidden />;
}

"use client";

import Image from "next/image";
import {
  type FormEvent,
  type PointerEvent,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import styles from "./page.module.css";

type WordStats = {
  played: number;
  wins: number;
  streak: number;
  bestStreak: number;
  lastPlayed: string;
};

type WordSave = {
  date: string;
  guesses: string[];
  solved: boolean;
  locked: boolean;
  stats: WordStats;
};

type WordPuzzle = { word: string; hint: string };

type WordInit = {
  guesses: string[];
  solved: boolean;
  locked: boolean;
  status: string;
  stats: WordStats;
};

type Layer = { id: string; name: string; pixels: string[] };
type GalleryItem = { id: string; dataUrl: string; createdAt: number };
type StudioState = {
  layers: Layer[];
  activeLayerId: string;
  onionSkin: boolean;
  gallery: GalleryItem[];
};

type Crop = { id: string; progress: number };
type Upgrades = { growth: number; yield: number; slots: number };
type GardenState = {
  balance: number;
  crops: Crop[];
  upgrades: Upgrades;
  lastTick: number;
};

const WORD_STORAGE_KEY = "fun-games/word-quest/v1";
const STUDIO_STORAGE_KEY = "fun-games/pixel-studio/v1";
const GARDEN_STORAGE_KEY = "fun-games/idle-garden/v1";

const GRID_SIZE = 16;
const CANVAS_SIZE = 340;
const MAX_GALLERY = 9;
const MAX_TRIES = 6;
const MAX_CROPS = 6;

const PUZZLES: WordPuzzle[] = [
  { word: "aurora", hint: "Dancing lights that paint polar skies." },
  { word: "meadow", hint: "Where wildflowers gather in open sunlight." },
  { word: "cipher", hint: "Scrambled secrets waiting to be decoded." },
  { word: "ember", hint: "A coal that glows after the flame fades." },
  { word: "zenith", hint: "The very top point in the sky above you." },
  { word: "harbor", hint: "Safe place for ships to rest." },
  { word: "quartz", hint: "A crystal you might find inside geodes." },
  { word: "fabric", hint: "Interlaced threads make this everyday material." },
  { word: "orchard", hint: "Rows of trees grown for fruit." },
  { word: "lagoon", hint: "A calm body of water separated from the sea." },
];

const numberFormat = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

const dateKey = () => new Date().toISOString().slice(0, 10);
const yesterdayKey = (key: string) => {
  const current = new Date(key);
  current.setDate(current.getDate() - 1);
  return current.toISOString().slice(0, 10);
};

const baseStats = (): WordStats => ({
  played: 0,
  wins: 0,
  streak: 0,
  bestStreak: 0,
  lastPlayed: "",
});

const puzzleForDate = (key: string) => {
  const seed = Math.abs(Math.floor(new Date(key).getTime() / 86400000));
  const index = seed % PUZZLES.length;
  return PUZZLES[index];
};

const buildWordInit = (today: string, puzzle: WordPuzzle): WordInit => {
  const fallbackStats = baseStats();
  const empty: WordInit = {
    guesses: [],
    solved: false,
    locked: false,
    status: "Fresh puzzle—6 tries to solve it!",
    stats: fallbackStats,
  };

  if (typeof window === "undefined") return empty;
  const raw = localStorage.getItem(WORD_STORAGE_KEY);
  if (!raw) return empty;

  try {
    const saved: WordSave = JSON.parse(raw);
    const stats = saved.stats ?? fallbackStats;
    if (saved.date !== today) {
      return { ...empty, stats };
    }

    const solved = Boolean(saved.solved);
    const locked = Boolean(saved.locked);
    const status = solved
      ? "Already solved—streak is safe."
      : locked
        ? `Locked for today. Answer was ${puzzle.word.toUpperCase()}.`
        : "Keep going—today's word awaits!";

    return {
      guesses: saved.guesses ?? [],
      solved,
      locked,
      status,
      stats,
    };
  } catch {
    return empty;
  }
};

const createLayer = (name: string): Layer => ({
  id: crypto.randomUUID ? crypto.randomUUID() : `${name}-${Date.now()}`,
  name,
  pixels: Array(GRID_SIZE * GRID_SIZE).fill(""),
});

const defaultStudioState = (): StudioState => {
  const base = createLayer("Base Layer");
  return {
    layers: [base],
    activeLayerId: base.id,
    onionSkin: true,
    gallery: [],
  };
};

const defaultGardenState = (): GardenState => ({
  balance: 24,
  crops: [
    { id: "plot-1", progress: 0 },
    { id: "plot-2", progress: 0.35 },
    { id: "plot-3", progress: 0.7 },
  ],
  upgrades: { growth: 0, yield: 0, slots: 0 },
  lastTick: Date.now(),
});

const evaluateGuess = (guess: string, answer: string) => {
  const letters = guess.split("");
  const exact = letters.filter((char, idx) => answer[idx] === char).length;
  const present = letters.filter((char) => answer.includes(char)).length;
  return { exact, present };
};

function WordQuest() {
  const today = useMemo(() => dateKey(), []);
  const puzzle = useMemo(() => puzzleForDate(today), [today]);
  const wordInit = useMemo(() => buildWordInit(today, puzzle), [today, puzzle]);

  const [guesses, setGuesses] = useState<string[]>(wordInit.guesses);
  const [input, setInput] = useState("");
  const [solved, setSolved] = useState(wordInit.solved);
  const [locked, setLocked] = useState(wordInit.locked);
  const [status, setStatus] = useState(wordInit.status);
  const [stats, setStats] = useState<WordStats>(wordInit.stats);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const payload: WordSave = {
      date: today,
      guesses,
      solved,
      locked,
      stats,
    };
    localStorage.setItem(WORD_STORAGE_KEY, JSON.stringify(payload));
  }, [today, guesses, solved, locked, stats]);

  const submitGuess = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (solved || locked) {
      setStatus("Daily puzzle complete. New word arrives tomorrow.");
      setInput("");
      return;
    }

    const guess = input.trim().toLowerCase();
    if (!guess) {
      setStatus("Type a guess first.");
      return;
    }

    const updatedGuesses = [...guesses, guess];
    let nextStats = { ...stats };
    if (guesses.length === 0) {
      nextStats.played += 1;
    }

    if (guess === puzzle.word.toLowerCase()) {
      const isYesterday = stats.lastPlayed === yesterdayKey(today);
      const streak = isYesterday ? stats.streak + 1 : 1;
      nextStats = {
        ...nextStats,
        wins: nextStats.wins + 1,
        streak,
        bestStreak: Math.max(nextStats.bestStreak, streak),
        lastPlayed: today,
      };
      setSolved(true);
      setStatus("Solved! Streak continues.");
    } else if (updatedGuesses.length >= MAX_TRIES) {
      nextStats = { ...nextStats, streak: 0, lastPlayed: today };
      setLocked(true);
      setStatus(`Out of tries. The word was “${puzzle.word.toUpperCase()}”.`);
    } else {
      setStatus("Not quite—keep guessing!");
    }

    setGuesses(updatedGuesses);
    setStats(nextStats);
    setInput("");
  };

  const remaining = Math.max(0, MAX_TRIES - guesses.length);
  const solvedText = solved ? "Solved" : locked ? "Locked" : "In progress";

  return (
    <div className={styles.gameCard}>
      <div className={styles.sectionHeader}>
        <div>
          <p className={styles.kicker}>Word Quest</p>
          <h2>Daily word puzzle</h2>
          <p className={styles.subtle}>
            {puzzle.word.length} letters • {puzzle.hint}
          </p>
        </div>
        <span className={styles.badge}>{solvedText}</span>
      </div>

      <form className={styles.inputRow} onSubmit={submitGuess}>
        <input
          className={styles.textInput}
          type="text"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Your guess..."
          maxLength={12}
        />
        <button className={styles.primaryBtn} type="submit">
          Guess
        </button>
      </form>

      <p className={styles.smallText}>
        {status} {remaining > 0 && !solved && !locked
          ? `(${remaining} tries left)`
          : null}
      </p>

      <div className={styles.guessList}>
        {guesses.length === 0 ? (
          <p className={styles.subtle}>No guesses yet—take your first shot.</p>
        ) : (
          guesses.map((guess) => {
            const feedback = evaluateGuess(guess, puzzle.word.toLowerCase());
            return (
              <div key={guess} className={styles.guessRow}>
                <span className={styles.guessWord}>{guess.toUpperCase()}</span>
                <div className={styles.guessMeta}>
                  <span>{feedback.exact} exact</span>
                  <span>{feedback.present} present</span>
                </div>
              </div>
            );
          })
        )}
      </div>

      <div className={styles.statsRow}>
        <div>
          <p className={styles.subtle}>Played</p>
          <strong>{stats.played}</strong>
        </div>
        <div>
          <p className={styles.subtle}>Wins</p>
          <strong>{stats.wins}</strong>
        </div>
        <div>
          <p className={styles.subtle}>Current Streak</p>
          <strong>{stats.streak}</strong>
        </div>
        <div>
          <p className={styles.subtle}>Best Streak</p>
          <strong>{stats.bestStreak}</strong>
        </div>
      </div>
    </div>
  );
}

const drawStudio = (state: StudioState, canvas: HTMLCanvasElement | null) => {
  if (!canvas) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const cellSize = CANVAS_SIZE / GRID_SIZE;

  ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);
  state.layers.forEach((layer) => {
    const alpha =
      state.onionSkin && layer.id !== state.activeLayerId ? 0.35 : 1;
    ctx.globalAlpha = alpha;
    layer.pixels.forEach((color, index) => {
      if (!color) return;
      const x = index % GRID_SIZE;
      const y = Math.floor(index / GRID_SIZE);
      ctx.fillStyle = color;
      ctx.fillRect(x * cellSize, y * cellSize, cellSize, cellSize);
    });
  });

  ctx.globalAlpha = 1;
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(255,255,255,0.08)";
  for (let i = 0; i <= GRID_SIZE; i += 1) {
    const pos = i * cellSize;
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, CANVAS_SIZE);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(CANVAS_SIZE, pos);
    ctx.stroke();
  }
};

const ratesFor = (upgrades: Upgrades) => {
  const growthPerSec = 0.04 * (1 + upgrades.growth * 0.35);
  const yieldPerHarvest = 8 * (1 + upgrades.yield * 0.45);
  return { growthPerSec, yieldPerHarvest };
};

const applyElapsed = (state: GardenState, elapsedSec: number) => {
  if (elapsedSec <= 0) return { ...state, lastTick: Date.now() };
  const { growthPerSec, yieldPerHarvest } = ratesFor(state.upgrades);
  let earned = 0;
  const crops = state.crops.map((crop) => {
    let progress = crop.progress + elapsedSec * growthPerSec;
    while (progress >= 1) {
      earned += yieldPerHarvest;
      progress -= 1;
    }
    return { ...crop, progress: Math.min(progress, 1.25) };
  });
  return {
    ...state,
    crops,
    balance: Math.round(state.balance + earned),
    lastTick: Date.now(),
  };
};

function PixelArtStudio() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [studio, setStudio] = useState<StudioState>(() => {
    if (typeof window === "undefined") return defaultStudioState();
    const raw = localStorage.getItem(STUDIO_STORAGE_KEY);
    if (raw) {
      try {
        const parsed: StudioState = JSON.parse(raw);
        if (parsed.layers?.length) {
          return parsed;
        }
      } catch {
        // Ignore bad data.
      }
    }
    return defaultStudioState();
  });
  const hydrated = useRef(false);
  const [color, setColor] = useState("#7c3aed");
  const [painting, setPainting] = useState(false);

  useEffect(() => {
    hydrated.current = true;
  }, []);

  useEffect(() => {
    drawStudio(studio, canvasRef.current);
  }, [studio]);

  useEffect(() => {
    if (!hydrated.current || typeof window === "undefined") return;
    localStorage.setItem(STUDIO_STORAGE_KEY, JSON.stringify(studio));
  }, [studio]);

  useEffect(() => {
    const stop = () => setPainting(false);
    window.addEventListener("pointerup", stop);
    return () => window.removeEventListener("pointerup", stop);
  }, []);

  const activeLayer =
    studio.layers.find((layer) => layer.id === studio.activeLayerId) ??
    studio.layers[0];

  const paintAt = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas || !activeLayer) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = CANVAS_SIZE / rect.width;
    const scaleY = CANVAS_SIZE / rect.height;
    const x =
      Math.floor((clientX - rect.left) * scaleX / (CANVAS_SIZE / GRID_SIZE));
    const y =
      Math.floor((clientY - rect.top) * scaleY / (CANVAS_SIZE / GRID_SIZE));
    if (x < 0 || y < 0 || x >= GRID_SIZE || y >= GRID_SIZE) return;
    const index = y * GRID_SIZE + x;

    setStudio((prev) => {
      const layers = prev.layers.map((layer) => {
        if (layer.id !== prev.activeLayerId) return layer;
        const pixels = [...layer.pixels];
        pixels[index] = color;
        return { ...layer, pixels };
      });
      return { ...prev, layers };
    });
  };

  const handlePointerDown = (event: PointerEvent<HTMLCanvasElement>) => {
    setPainting(true);
    paintAt(event.clientX, event.clientY);
  };

  const handlePointerMove = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!painting) return;
    paintAt(event.clientX, event.clientY);
  };

  const addLayer = () => {
    const layer = createLayer(`Layer ${studio.layers.length + 1}`);
    setStudio((prev) => ({
      ...prev,
      layers: [...prev.layers, layer],
      activeLayerId: layer.id,
    }));
  };

  const clearLayer = () => {
    if (!activeLayer) return;
    setStudio((prev) => ({
      ...prev,
      layers: prev.layers.map((layer) =>
        layer.id === activeLayer.id
          ? { ...layer, pixels: Array(GRID_SIZE * GRID_SIZE).fill("") }
          : layer,
      ),
    }));
  };

  const saveFrame = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL("image/png");
    setStudio((prev) => ({
      ...prev,
      gallery: [
        {
          id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}`,
          dataUrl,
          createdAt: Date.now(),
        },
        ...prev.gallery,
      ].slice(0, MAX_GALLERY),
    }));
  };

  const toggleOnionSkin = () => {
    setStudio((prev) => ({ ...prev, onionSkin: !prev.onionSkin }));
  };

  return (
    <div className={styles.gameCard}>
      <div className={styles.sectionHeader}>
        <div>
          <p className={styles.kicker}>Pixel Art Studio</p>
          <h2>Canvas with layers & onion skin</h2>
          <p className={styles.subtle}>
            Paint on a 16×16 grid, stack layers, and stash frames in your
            gallery.
          </p>
        </div>
        <div className={styles.inlineActions}>
          <label className={styles.colorPicker}>
            <span>Brush</span>
            <input
              type="color"
              value={color}
              onChange={(event) => setColor(event.target.value)}
            />
          </label>
          <button
            type="button"
            className={styles.secondaryBtn}
            onClick={toggleOnionSkin}
          >
            Onion skin: {studio.onionSkin ? "On" : "Off"}
          </button>
        </div>
      </div>

      <div className={styles.studioRow}>
        <div className={styles.canvasWrap}>
          <canvas
            ref={canvasRef}
            width={CANVAS_SIZE}
            height={CANVAS_SIZE}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            className={styles.canvas}
          />
          <div className={styles.canvasActions}>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={clearLayer}
            >
              Clear layer
            </button>
            <button type="button" className={styles.secondaryBtn} onClick={addLayer}>
              Add layer
            </button>
            <button type="button" className={styles.primaryBtn} onClick={saveFrame}>
              Save to gallery
            </button>
          </div>
        </div>

        <div className={styles.layerList}>
          {studio.layers.map((layer, index) => (
            <button
              key={layer.id}
              type="button"
              onClick={() =>
                setStudio((prev) => ({ ...prev, activeLayerId: layer.id }))
              }
              className={`${styles.layerItem} ${
                layer.id === studio.activeLayerId ? styles.layerItemActive : ""
              }`}
            >
              <div>
                <p className={styles.subtle}>{layer.name}</p>
                <strong>{layer.pixels.filter(Boolean).length} pixels</strong>
              </div>
              <span className={styles.subtle}>#{index + 1}</span>
            </button>
          ))}
        </div>
      </div>

      <div className={styles.gallery}>
        <div className={styles.sectionHeader}>
          <h3>Gallery</h3>
          <p className={styles.subtle}>
            {studio.gallery.length === 0
              ? "Save a frame to start your collection."
              : `${studio.gallery.length} saved frame${studio.gallery.length > 1 ? "s" : ""}`}
          </p>
        </div>
        <div className={styles.galleryGrid}>
          {studio.gallery.map((item) => (
            <div key={item.id} className={styles.galleryItem}>
              <Image
                src={item.dataUrl}
                alt="Pixel art frame"
                width={120}
                height={120}
                className={styles.galleryThumb}
                unoptimized
              />
              <p className={styles.subtle}>
                Saved {new Date(item.createdAt).toLocaleTimeString()}
              </p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function IdleGarden() {
  const [state, setState] = useState<GardenState>(() => {
    const base = defaultGardenState();
    if (typeof window === "undefined") return base;
    const raw = localStorage.getItem(GARDEN_STORAGE_KEY);
    if (raw) {
      try {
        const parsed: GardenState = JSON.parse(raw);
        const elapsed = Math.max(
          0,
          (Date.now() - (parsed.lastTick ?? Date.now())) / 1000,
        );
        return applyElapsed({ ...parsed, lastTick: Date.now() }, elapsed);
      } catch {
        return base;
      }
    }
    return base;
  });
  const hydrated = useRef(false);

  useEffect(() => {
    hydrated.current = true;
  }, []);

  useEffect(() => {
    if (!hydrated.current || typeof window === "undefined") return;
    localStorage.setItem(GARDEN_STORAGE_KEY, JSON.stringify(state));
  }, [state]);

  useEffect(() => {
    const timer = setInterval(() => {
      setState((prev) =>
        applyElapsed(prev, (Date.now() - prev.lastTick) / 1000),
      );
    }, 1200);
    return () => clearInterval(timer);
  }, []);

  const { growthPerSec, yieldPerHarvest } = ratesFor(state.upgrades);
  const readyCrops = state.crops.filter((crop) => crop.progress >= 1).length;

  const harvest = () => {
    setState((prev) => {
      let earned = 0;
      const crops = prev.crops.map((crop) => {
        if (crop.progress >= 1) {
          earned += yieldPerHarvest;
          return { ...crop, progress: 0 };
        }
        return crop;
      });
      if (earned === 0) return prev;
      return {
        ...prev,
        crops,
        balance: Math.round(prev.balance + earned),
        lastTick: Date.now(),
      };
    });
  };

  const upgradeGrowth = () => {
    const cost = 40 + state.upgrades.growth * 25;
    if (state.balance < cost) return;
    setState((prev) => ({
      ...prev,
      upgrades: { ...prev.upgrades, growth: prev.upgrades.growth + 1 },
      balance: prev.balance - cost,
    }));
  };

  const upgradeYield = () => {
    const cost = 45 + state.upgrades.yield * 30;
    if (state.balance < cost) return;
    setState((prev) => ({
      ...prev,
      upgrades: { ...prev.upgrades, yield: prev.upgrades.yield + 1 },
      balance: prev.balance - cost,
    }));
  };

  const addPlot = () => {
    if (state.crops.length >= MAX_CROPS) return;
    const cost = 60 + state.upgrades.slots * 40;
    if (state.balance < cost) return;
    setState((prev) => ({
      ...prev,
      balance: prev.balance - cost,
      upgrades: { ...prev.upgrades, slots: prev.upgrades.slots + 1 },
      crops: [
        ...prev.crops,
        { id: `plot-${prev.crops.length + 1}`, progress: 0 },
      ],
    }));
  };

  return (
    <div className={styles.gameCard}>
      <div className={styles.sectionHeader}>
        <div>
          <p className={styles.kicker}>Idle Garden</p>
          <h2>Grow offline, harvest for upgrades</h2>
          <p className={styles.subtle}>
            Crops advance while you&apos;re away. Harvest coins to boost growth,
            yield, or add plots.
          </p>
        </div>
        <span className={styles.badge}>
          Balance: {numberFormat.format(state.balance)}c
        </span>
      </div>

      <div className={styles.controlRow}>
        <button className={styles.primaryBtn} type="button" onClick={harvest}>
          Harvest ready crops{" "}
          {readyCrops > 0 ? `(+${readyCrops * yieldPerHarvest}c)` : ""}
        </button>
        <div className={styles.chips}>
          <span className={styles.chip}>Growth {state.upgrades.growth + 1}×</span>
          <span className={styles.chip}>Yield {state.upgrades.yield + 1}×</span>
          <span className={styles.chip}>{state.crops.length} plots</span>
        </div>
      </div>

      <div className={styles.gardenGrid}>
        {state.crops.map((crop) => (
          <div key={crop.id} className={styles.cropCard}>
            <div className={styles.cropHeader}>
              <p className={styles.subtle}>{crop.id.replace("-", " ")}</p>
              <span className={styles.badge}>
                {Math.min(100, Math.round(crop.progress * 100))}% grown
              </span>
            </div>
            <div className={styles.progressBar}>
              <div
                className={styles.progressFill}
                style={{ width: `${Math.min(100, crop.progress * 100)}%` }}
              />
            </div>
            <p className={styles.smallText}>
              +{yieldPerHarvest}c per harvest • {growthPerSec.toFixed(2)} growth/sec
            </p>
          </div>
        ))}
      </div>

      <div className={styles.controlRow}>
        <button className={styles.secondaryBtn} type="button" onClick={upgradeGrowth}>
          Upgrade growth ({40 + state.upgrades.growth * 25}c)
        </button>
        <button className={styles.secondaryBtn} type="button" onClick={upgradeYield}>
          Upgrade yield ({45 + state.upgrades.yield * 30}c)
        </button>
        <button
          className={styles.secondaryBtn}
          type="button"
          onClick={addPlot}
          disabled={state.crops.length >= MAX_CROPS}
        >
          Add plot{" "}
          {state.crops.length >= MAX_CROPS
            ? "Maxed"
            : `${60 + state.upgrades.slots * 40}c`}
        </button>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <p className={styles.kicker}>Fun & Games</p>
          <h1>Three browser-friendly games in one Next.js app.</h1>
          <p className={styles.subtle}>
            Word Quest, Pixel Art Studio, and Idle Garden share a single page,
            local storage, and quick interactions—perfect for tinkering offline.
          </p>
        </div>
        <div className={styles.heroStats}>
          <div>
            <p className={styles.subtle}>Storage</p>
            <strong>Local-first</strong>
          </div>
          <div>
            <p className={styles.subtle}>Mode</p>
            <strong>Single page</strong>
          </div>
          <div>
            <p className={styles.subtle}>Stack</p>
            <strong>Next 16 + React 19</strong>
          </div>
        </div>
      </header>

      <main className={styles.grid}>
        <WordQuest />
        <PixelArtStudio />
        <IdleGarden />
      </main>
    </div>
  );
}

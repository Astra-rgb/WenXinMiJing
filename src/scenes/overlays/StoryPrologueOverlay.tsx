import { useCallback, useEffect, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { PROLOGUE_INTRO_LINES, PROLOGUE_SEAL_OUTRO_LINES } from '../../modules/tutorial/PrologueBuilder';
import { VermilionSealButton } from '../../ui/primitives/VermilionSealButton';
import { SCENE_IDS } from '../../core/constants/scene.constants';

type StoryMode = 'intro' | 'seal_outro';

interface StoryStage {
  kicker: string;
  title: string;
  lines: readonly string[];
  hint: string;
}

const STORY_STAGES: Record<StoryMode, StoryStage> = {
  intro: {
    kicker: '卷首',
    title: '封魔残章',
    lines: PROLOGUE_INTRO_LINES,
    hint: '点击卷面或按空格，逐句展卷',
  },
  seal_outro: {
    kicker: '合笔',
    title: '三百年后',
    lines: PROLOGUE_SEAL_OUTRO_LINES,
    hint: '点击卷面或按空格，合笔落印',
  },
};

/**
 * SPEC-061 全屏宣纸水墨过场：
 * - intro：卷首 4 句引子，读完/跳过后进入三百年前「封魔残章」画卷；
 * - seal_outro：合笔封卷转场三百年后 3 句，读完/跳过后回归孤崖残宗初始状态。
 */
export function StoryPrologueOverlay(): JSX.Element | null {
  const step = useGameStore((state) => state.save?.tutorial?.step);
  const scene = useGameStore((state) => state.scene);
  const completePrologueIntro = useGameStore((state) => state.completePrologueIntro);
  const finishPrologueToSect = useGameStore((state) => state.finishPrologueToSect);
  const skipTutorial = useGameStore((state) => state.skipTutorial);
  const mode: StoryMode | null = step === 'prologue_intro'
    ? 'intro'
    : step === 'prologue_seal_outro'
      ? 'seal_outro'
      : null;
  const [lineIndex, setLineIndex] = useState(0);

  useEffect(() => {
    setLineIndex(0);
  }, [mode]);

  const stage = mode ? STORY_STAGES[mode] : null;

  const advance = useCallback(() => {
    if (!mode || !stage) return;
    if (lineIndex < stage.lines.length - 1) {
      setLineIndex((current) => Math.min(stage.lines.length - 1, current + 1));
      return;
    }
    if (mode === 'intro') completePrologueIntro();
    else finishPrologueToSect(false);
  }, [mode, stage, lineIndex, completePrologueIntro, finishPrologueToSect]);

  useEffect(() => {
    if (!mode || scene === SCENE_IDS.loading) return undefined;
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === ' ' || event.key === 'Enter') {
        event.preventDefault();
        advance();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mode, scene, advance]);

  // 载入过场期间不渲染卷首/合笔幕，避免压在 loading 画面上
  if (scene === SCENE_IDS.loading || !mode || !stage) return null;

  const isLastLine = lineIndex >= stage.lines.length - 1;
  const primaryLabel = !isLastLine ? '下一句' : mode === 'intro' ? '踏入画卷' : '步入残宗';

  return (
    <div
      className={`story-prologue-mask is-${mode}`}
      data-ui-id="overlay.story-prologue"
      data-story-mode={mode}
      role="dialog"
      aria-modal="true"
      aria-label={stage.title}
      onClick={advance}
    >
      <div className="story-prologue-wash" aria-hidden="true" />
      <div className="story-prologue-scroll">
        <div className="story-prologue-head">
          <span className="story-prologue-kicker">{stage.kicker}</span>
          <span className="story-prologue-title">{stage.title}</span>
          <span className="story-prologue-rule" aria-hidden="true" />
        </div>
        <div className="story-prologue-lines" aria-live="polite">
          {stage.lines.slice(0, lineIndex + 1).map((line, index) => (
            <p
              key={line}
              className={`story-prologue-line${index === lineIndex ? ' is-current' : ''}`}
              style={{ ['--prologue-line-index' as string]: `${index}` }}
            >
              {line}
            </p>
          ))}
        </div>
        <div className="story-prologue-foot">
          <span className="story-prologue-progress">{lineIndex + 1} / {stage.lines.length}</span>
          <span className="story-prologue-hint">{stage.hint}</span>
          <span className="story-prologue-actions">
            {mode === 'intro' && (
              <button
                type="button"
                className="story-prologue-skip-link"
                data-ui-id="overlay.story-prologue-skip"
                onClick={(event) => {
                  event.stopPropagation();
                  skipTutorial();
                }}
              >
                跳过序章
              </button>
            )}
            <span onClick={(event) => event.stopPropagation()}>
              <VermilionSealButton
                size="sm"
                onClick={() => advance()}
                title={mode === 'seal_outro' && isLastLine ? '合笔落印，回归三百年后孤崖残宗' : '展开下一句'}
              >
                {primaryLabel}
              </VermilionSealButton>
            </span>
          </span>
        </div>
      </div>
    </div>
  );
}

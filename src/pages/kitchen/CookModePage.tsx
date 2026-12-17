import React, { useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  GalleryHorizontalEnd,
  LayoutList,
  Sun,
  Timer,
} from "lucide-react";
import { Bowl, isSeasoningBatch } from "@/components/kitchen/Bowls";
import { StepHeatBadge } from "@/components/kitchen/StepHeatBadge";
import { GlobalTimerBar } from "@/components/shell/GlobalTimerBar";
import { Button } from "@/components/ui/button";
import { syncSystemBars } from "@/adapters/device";
import { countPrepBowls } from "@/core/kitchen/parser";
import { buildStepSegments } from "@/core/kitchen/timerTokens";
import { cn } from "@/lib/utils";
import { useRecipeStore } from "@/stores/recipeStore";
import { formatClock, useTimerStore } from "@/stores/timerStore";
import { toast } from "@/stores/toastStore";

export function CookModePage() {
  const { id = "" } = useParams();
  const navigate = useNavigate();
  const recipe = useRecipeStore((s) => s.recipes.find((r) => r.id === id));
  const keepScreenAwake = useTimerStore((s) => s.keepScreenAwake);
  const setPageKeepAwake = useTimerStore((s) => s.setPageKeepAwake);
  const timers = useTimerStore((s) => s.timers);
  const tapRecipeTimeTag = useTimerStore((s) => s.tapRecipeTimeTag);
  const getTimer = useTimerStore((s) => s.getTimer);

  const [layoutMode, setLayoutMode] = useState<"cards" | "deck">("cards");
  const [deckIndex, setDeckIndex] = useState(0);
  const [readyBowls, setReadyBowls] = useState<string[]>([]);
  const [doneSteps, setDoneSteps] = useState<number[]>([]);

  useEffect(() => {
    syncSystemBars();
    void setPageKeepAwake(true);
    return () => {
      syncSystemBars();
      void setPageKeepAwake(false);
    };
  }, [setPageKeepAwake]);

  const batches = recipe?.ingredientBowls || [];
  const prepBowlCount = useMemo(() => countPrepBowls(batches), [batches]);

  if (!recipe || recipe.steps.length === 0) {
    return (
      <div className="cook-theme min-h-dvh bg-background text-foreground flex flex-col items-center justify-center p-6 text-center">
        <p className="text-muted-foreground mb-4 text-[15px]">该菜谱暂无可跟做的步骤。</p>
        <Button type="button" onClick={() => navigate("/recipes")}>
          返回菜本
        </Button>
      </div>
    );
  }

  const toggleBowl = (bowlId: string) => {
    setReadyBowls((prev) =>
      prev.includes(bowlId) ? prev.filter((x) => x !== bowlId) : [...prev, bowlId],
    );
  };

  const toggleStep = (stepNo: number) => {
    setDoneSteps((prev) =>
      prev.includes(stepNo) ? prev.filter((x) => x !== stepNo) : [...prev, stepNo],
    );
  };

  const currentStep = recipe.steps[Math.min(deckIndex, recipe.steps.length - 1)];

  const renderStepContent = (step: typeof currentStep) => {
    const segs = buildStepSegments(step);
    void timers;
    return (
      <>
        <StepHeatBadge heat={step.heat} inline />
        {segs.map((seg) => {
          if (seg.type === "text") return <span key={seg.key}>{seg.content}</span>;
          const running = getTimer(recipe.id, seg.key);
          return (
            <button
              key={seg.key}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void tapRecipeTimeTag({
                  recipeId: recipe.id,
                  recipeTitle: recipe.title,
                  stepNo: step.stepNo,
                  segKey: seg.key,
                  label: seg.label,
                  seconds: seg.seconds,
                });
              }}
              className={cn(
                "time-chip",
                running ? (running.paused ? "is-paused" : "is-running") : "",
              )}
            >
              <Timer className="w-4 h-4" aria-hidden="true" />
              <span>{running ? formatClock(running.remainingSec) : seg.label}</span>
            </button>
          );
        })}
      </>
    );
  };

  const prepBatches = batches.filter((b) => !isSeasoningBatch(b));
  const seasoningBatches = batches.filter(isSeasoningBatch);
  const nextStepNo = recipe.steps.find((st) => !doneSteps.includes(st.stepNo))?.stepNo;

  return (
    <div className="cook-theme min-h-dvh bg-background text-foreground">
      <div className="max-w-2xl mx-auto px-4 sm:px-6 pt-4 pb-36">
        {/* Header */}
        <header className="flex items-center justify-between gap-2 mb-5">
          <button
            type="button"
            onClick={() => navigate(`/recipes/${recipe.id}`)}
            aria-label="退出跟做"
            className="grid place-items-center w-10 h-10 rounded-[6px] text-foreground hover:bg-card cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" aria-hidden="true" />
          </button>

          <h1 className="flex-1 min-w-0 text-[20px] sm:text-[22px] font-semibold leading-tight text-foreground m-0 truncate">
            {recipe.title}
          </h1>

          <span
            className="hidden sm:inline-flex items-center gap-1 text-[12px] text-muted-foreground shrink-0"
            title={keepScreenAwake ? "屏幕常亮中" : "跟做视图"}
          >
            <Sun className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
            {keepScreenAwake ? "屏幕常亮" : "跟做中"}
          </span>

          <div className="flex items-center rounded-[6px] p-0.5 bg-card border border-border shrink-0">
            <button
              type="button"
              onClick={() => setLayoutMode("cards")}
              aria-label="多卡片流视图"
              aria-pressed={layoutMode === "cards"}
              className={cn(
                "w-9 h-8 rounded-[5px] flex items-center justify-center cursor-pointer transition-colors",
                layoutMode === "cards"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <LayoutList className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode("deck")}
              aria-label="单卡翻页视图"
              aria-pressed={layoutMode === "deck"}
              className={cn(
                "w-9 h-8 rounded-[5px] flex items-center justify-center cursor-pointer transition-colors",
                layoutMode === "deck"
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground",
              )}
            >
              <GalleryHorizontalEnd className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </header>

        {/* Prep Bowls */}
        {batches.length > 0 && (
          <section className="mb-6" aria-labelledby="prep-heading">
            <h2
              id="prep-heading"
              className="text-[13.5px] font-semibold text-foreground m-0 mb-3 tabular-nums"
            >
              备齐 {readyBowls.length}/{batches.length}
              {prepBowlCount > 0 && (
                <span className="font-normal text-muted-foreground">，共 {prepBowlCount} 碗</span>
              )}
            </h2>

            {prepBatches.length > 0 && (
              <div className="flex gap-3 overflow-x-auto no-scrollbar -mx-4 px-4 sm:-mx-6 sm:px-6 pb-1 items-start">
                {prepBatches.map((batch) => (
                  <div key={batch.id} className="shrink-0 w-[9.5rem] [&>.bowl]:w-full">
                    <Bowl
                      batch={batch}
                      index={batches.indexOf(batch)}
                      ready={readyBowls.includes(batch.id)}
                      onToggle={() => toggleBowl(batch.id)}
                    />
                  </div>
                ))}
              </div>
            )}

            {seasoningBatches.map((batch) => {
              const ready = readyBowls.includes(batch.id);
              return (
                <button
                  key={batch.id}
                  type="button"
                  onClick={() => toggleBowl(batch.id)}
                  aria-pressed={ready}
                  className={cn(
                    "mt-3 w-full text-left rounded-[8px] px-3.5 py-2.5 border cursor-pointer flex items-start gap-3 transition-colors",
                    ready
                      ? "border-[#54D1CE] bg-[#163A3C]"
                      : "border-border bg-card hover:border-primary/60",
                  )}
                >
                  <span
                    className={cn(
                      "shrink-0 mt-0.5 w-5 h-5 rounded-[4px] border-2 flex items-center justify-center",
                      ready
                        ? "bg-primary border-primary text-primary-foreground"
                        : "border-muted-foreground",
                    )}
                  >
                    {ready && <Check className="w-3.5 h-3.5" strokeWidth={3} aria-hidden="true" />}
                  </span>
                  <span className="min-w-0">
                    <span className="text-[14px] font-semibold leading-none text-foreground">
                      调料台
                    </span>
                    <span className="block text-[13.5px] text-muted-foreground mt-1">
                      {batch.items.join("、")}
                    </span>
                  </span>
                </button>
              );
            })}
          </section>
        )}

        {/* Steps: Cards or Deck */}
        {layoutMode === "cards" ? (
          <ol className="list-none m-0 p-0 flex flex-col gap-2.5">
            {recipe.steps.map((step) => {
              const done = doneSteps.includes(step.stepNo);
              const isNext = step.stepNo === nextStepNo;
              return (
                <li key={step.stepNo}>
                  <div
                    role="button"
                    tabIndex={0}
                    aria-pressed={done}
                    onClick={() => toggleStep(step.stepNo)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleStep(step.stepNo);
                      }
                    }}
                    className={cn(
                      "grid grid-cols-[2.5rem_1fr] gap-x-3 rounded-[8px] p-4 cursor-pointer transition-all",
                      done
                        ? "opacity-45 bg-card/40"
                        : isNext
                          ? "bg-card ring-2 ring-primary"
                          : "bg-card/70 hover:bg-card",
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className="text-[28px] font-semibold leading-none text-primary tabular-nums text-right"
                    >
                      {done ? (
                        <Check className="w-7 h-7 ml-auto text-primary" strokeWidth={3} />
                      ) : (
                        step.stepNo
                      )}
                    </span>
                    <div className="text-[19px] sm:text-[20px] font-medium text-foreground leading-[1.7]">
                      <span className="sr-only">
                        第 {step.stepNo} 步{done ? "，已完成" : ""}：
                      </span>
                      {renderStepContent(step)}
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="rounded-[8px] bg-card border border-border p-6 sm:p-8 min-h-[22rem] flex flex-col justify-between gap-8">
            <div>
              <div className="flex items-center justify-between mb-5">
                <span className="text-foreground tabular-nums leading-none">
                  <span className="text-[44px] font-semibold text-primary">
                    {currentStep.stepNo}
                  </span>
                  <span className="text-[18px] text-muted-foreground">
                    {" "}
                    / {recipe.steps.length}
                  </span>
                </span>
                <StepHeatBadge heat={currentStep.heat} />
              </div>
              <div className="text-[24px] sm:text-[28px] font-semibold text-foreground leading-[1.65]">
                {renderStepContent({ ...currentStep, heat: undefined })}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                disabled={deckIndex === 0}
                onClick={() => setDeckIndex((i) => Math.max(0, i - 1))}
                className="h-14 rounded-[8px] border border-border bg-background text-foreground font-semibold text-[15px] inline-flex items-center justify-center gap-1.5 disabled:opacity-30 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" aria-hidden="true" />
                <span>上一步</span>
              </button>
              <button
                type="button"
                disabled={deckIndex >= recipe.steps.length - 1}
                onClick={() => setDeckIndex((i) => Math.min(recipe.steps.length - 1, i + 1))}
                className="h-14 rounded-[8px] bg-primary text-primary-foreground font-semibold text-[15px] inline-flex items-center justify-center gap-1.5 disabled:opacity-30 cursor-pointer"
              >
                <span>下一步</span>
                <ChevronRight className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Floating Timer Bar */}
      <GlobalTimerBar />

      {/* Bottom 52px Dish Complete Slab */}
      <div className="fixed bottom-0 left-0 right-0 z-30 bg-background/95 backdrop-blur-sm border-t border-border safe-bottom-bar">
        <div className="max-w-lg mx-auto px-3 py-2.5">
          <button
            type="button"
            onClick={() => {
              toast(`「${recipe.title}」出锅了！`, "success");
              navigate(`/recipes/${recipe.id}`);
            }}
            className="w-full h-[52px] rounded-[8px] bg-primary text-primary-foreground font-semibold text-[16px] inline-flex items-center justify-center gap-2 cursor-pointer hover:opacity-95"
          >
            <Check className="w-5 h-5" aria-hidden="true" />
            <span>出锅完成</span>
          </button>
        </div>
      </div>
    </div>
  );
}

export default CookModePage;

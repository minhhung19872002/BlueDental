import { useState } from "react";
import type { StageTab } from "./stageModel";

/** Whether the công đoạn form is laid out, and what a click on a tab does to it. */
export interface StageFold {
  open: boolean;
  onTabClick: (key: StageTab) => void;
}

interface FoldTarget {
  tab: StageTab;
  setTab: (key: StageTab) => void;
}

/**
 * The slip page's công đoạn block starts folded: no tab picked, the form hidden
 * (owner 2026-12-04, R-1369). A click on a tab opens it on that tab, a click on
 * the open tab folds it again; a save leaves it as it is. Picking a service row
 * above (`openKey`) opens it, since the user has already chosen the line.
 */
export function useStageFold(composer: FoldTarget, openKey: string | null): StageFold {
  const [open, setOpen] = useState(openKey !== null);
  const [seenKey, setSeenKey] = useState(openKey);
  if (openKey !== seenKey) {
    setSeenKey(openKey);
    if (openKey !== null) setOpen(true);
  }

  const onTabClick = (key: StageTab) => {
    if (open && composer.tab === key) {
      setOpen(false);
      return;
    }
    composer.setTab(key);
    setOpen(true);
  };

  return { open, onTabClick };
}

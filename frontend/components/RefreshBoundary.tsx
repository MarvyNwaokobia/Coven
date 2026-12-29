"use client";

import { Fragment, useState } from "react";
import PullToRefresh from "./PullToRefresh";

/**
 * Pulling to refresh draws the page again from scratch, so it loads its data afresh, without the
 * white flash of reloading the whole app. The indicator sits outside, so it survives the redraw.
 */
export default function RefreshBoundary({ children }: { children: React.ReactNode }) {
  const [round, setRound] = useState(0);
  return (
    <>
      <PullToRefresh onRefresh={() => setRound((r) => r + 1)} />
      <Fragment key={round}>{children}</Fragment>
    </>
  );
}

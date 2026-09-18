"use client";

// The primitives now live in @rico-matrix/ui so the migration and rewards
// pages can share them. Re-exported here under the names the staking
// components already use.
export {
  cx,
  useNowSeconds as useNow,
  PanelCard as Card,
  PanelBand as Band,
  MicroLabel,
  PanelChip as Chip,
  PanelTile as Tile,
  TokenBadge,
  PanelSpinner as Spinner,
  SplitActions as ActionBar,
  ChevronDown,
  ShieldIcon,
  ClockIcon,
  CoinsIcon,
  InfoIcon,
} from "@rico-matrix/ui";

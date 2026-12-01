--
-- Initial schema for the H-Toolbelt anonymous daily-usage telemetry.
-- One row per install per UTC day in install_days, plus one row per
-- (tool, outcome) total for that day in tool_counts. No column can hold an IP,
-- name, email, path, project or hardware identifier.
--
-- Author: Dr. Huoston Rodrigues
-- Website: https://huoston.art/
-- Email: hello@huoston.art
-- Version: 0.3.0
-- Created: 2026-12-01
-- Modified: 2026-12-01
-- License: GPL-3.0-or-later
-- SPDX-License-Identifier: GPL-3.0-or-later
--

CREATE TABLE install_days (
  install_id    TEXT NOT NULL,
  day           TEXT NOT NULL,
  first_run_day TEXT NOT NULL,
  class_code    TEXT,
  panel_version TEXT NOT NULL,
  ae_version    TEXT NOT NULL,
  os            TEXT NOT NULL CHECK (os IN ('win','mac')),
  received_day  TEXT NOT NULL,
  PRIMARY KEY (install_id, day)
);

CREATE TABLE tool_counts (
  install_id TEXT NOT NULL,
  day        TEXT NOT NULL,
  tool       TEXT NOT NULL,
  outcome    TEXT NOT NULL CHECK (outcome IN ('applied','refused','error')),
  count      INTEGER NOT NULL CHECK (count BETWEEN 1 AND 10000),
  PRIMARY KEY (install_id, day, tool, outcome)
);

CREATE INDEX idx_install_days_class_day ON install_days (class_code, day);
CREATE INDEX idx_install_days_first_run ON install_days (first_run_day);

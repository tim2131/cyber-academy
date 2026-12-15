-- 站長模式：permanent = 1 的沙盒是站長的正式資料，不會因閒置被清除
ALTER TABLE sandboxes ADD COLUMN permanent TINYINT(1) NOT NULL DEFAULT 0;

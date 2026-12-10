CREATE TABLE `role` (
	`id` text PRIMARY KEY NOT NULL,
	`code` text NOT NULL,
	`name` text NOT NULL,
	`description` text,
	`is_system` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `role_code_unique` ON `role` (`code`);--> statement-breakpoint
CREATE TABLE `role_permission` (
	`id` text PRIMARY KEY NOT NULL,
	`role_id` text NOT NULL,
	`permission` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`role_id`) REFERENCES `role`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `role_permission_roleId_permission_unique` ON `role_permission` (`role_id`,`permission`);--> statement-breakpoint
CREATE INDEX `role_permission_roleId_idx` ON `role_permission` (`role_id`);--> statement-breakpoint
ALTER TABLE `user` ADD `role_id` text REFERENCES role(id);--> statement-breakpoint
ALTER TABLE `user` ADD `phone` text;--> statement-breakpoint
ALTER TABLE `user` ADD `status` text DEFAULT 'active' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `user_phone_unique` ON `user` (`phone`);--> statement-breakpoint
INSERT OR IGNORE INTO `role` (`id`, `code`, `name`, `description`, `is_system`, `created_at`, `updated_at`)
SELECT
	'role_user',
	'user',
	'普通用户',
	'普通用户，仅可管理个人账户设置',
	1,
	cast(unixepoch('subsecond') * 1000 as integer),
	cast(unixepoch('subsecond') * 1000 as integer)
WHERE EXISTS (SELECT 1 FROM `user` WHERE `role_id` IS NULL);--> statement-breakpoint
INSERT OR IGNORE INTO `role_permission` (`id`, `role_id`, `permission`, `created_at`)
SELECT
	'rp_user_account_manage',
	`id`,
	'account:manage',
	cast(unixepoch('subsecond') * 1000 as integer)
FROM `role`
WHERE `code` = 'user'
	AND EXISTS (SELECT 1 FROM `user` WHERE `role_id` IS NULL);--> statement-breakpoint
UPDATE `user`
SET
	`role_id` = (SELECT `id` FROM `role` WHERE `code` = 'user' LIMIT 1),
	`status` = COALESCE(NULLIF(`status`, ''), 'active')
WHERE `role_id` IS NULL;
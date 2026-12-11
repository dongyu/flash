PRAGMA foreign_keys=OFF;--> statement-breakpoint
CREATE TABLE `__new_cms_entry` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`category_id` text,
	`author_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `cms_category`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`author_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
INSERT INTO `__new_cms_entry`("id", "title", "content", "status", "category_id", "author_id", "created_at", "updated_at") SELECT "id", "title", "content", "status", "category_id", "author_id", "created_at", "updated_at" FROM `cms_entry`;--> statement-breakpoint
DROP TABLE `cms_entry`;--> statement-breakpoint
ALTER TABLE `__new_cms_entry` RENAME TO `cms_entry`;--> statement-breakpoint
PRAGMA foreign_keys=ON;--> statement-breakpoint
CREATE INDEX `cms_entry_status_idx` ON `cms_entry` (`status`);--> statement-breakpoint
CREATE INDEX `cms_entry_categoryId_idx` ON `cms_entry` (`category_id`);--> statement-breakpoint
CREATE INDEX `cms_entry_authorId_idx` ON `cms_entry` (`author_id`);
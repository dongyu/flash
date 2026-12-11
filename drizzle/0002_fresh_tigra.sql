CREATE TABLE `cms_category` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`description` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cms_category_name_unique` ON `cms_category` (`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `cms_category_slug_unique` ON `cms_category` (`slug`);--> statement-breakpoint
CREATE TABLE `cms_entry` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`title` text NOT NULL,
	`slug` text NOT NULL,
	`excerpt` text,
	`content` text DEFAULT '' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`published_at` integer,
	`category_id` text,
	`cover_asset_id` text,
	`author_id` text,
	`meta_title` text,
	`meta_description` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`category_id`) REFERENCES `cms_category`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`cover_asset_id`) REFERENCES `media_asset`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`author_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cms_entry_type_slug_unique` ON `cms_entry` (`type`,`slug`);--> statement-breakpoint
CREATE INDEX `cms_entry_type_status_publishedAt_idx` ON `cms_entry` (`type`,`status`,`published_at`);--> statement-breakpoint
CREATE INDEX `cms_entry_categoryId_idx` ON `cms_entry` (`category_id`);--> statement-breakpoint
CREATE INDEX `cms_entry_coverAssetId_idx` ON `cms_entry` (`cover_asset_id`);--> statement-breakpoint
CREATE INDEX `cms_entry_authorId_idx` ON `cms_entry` (`author_id`);--> statement-breakpoint
CREATE TABLE `cms_entry_tag` (
	`entry_id` text NOT NULL,
	`tag_id` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	PRIMARY KEY(`entry_id`, `tag_id`),
	FOREIGN KEY (`entry_id`) REFERENCES `cms_entry`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`tag_id`) REFERENCES `cms_tag`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `cms_entry_tag_tagId_idx` ON `cms_entry_tag` (`tag_id`);--> statement-breakpoint
CREATE TABLE `cms_tag` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`updated_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cms_tag_name_unique` ON `cms_tag` (`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `cms_tag_slug_unique` ON `cms_tag` (`slug`);--> statement-breakpoint
CREATE TABLE `media_asset` (
	`id` text PRIMARY KEY NOT NULL,
	`storage_key` text NOT NULL,
	`url` text NOT NULL,
	`filename` text NOT NULL,
	`mime_type` text NOT NULL,
	`size` integer NOT NULL,
	`alt` text,
	`uploaded_by_id` text,
	`created_at` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`uploaded_by_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `media_asset_storage_key_unique` ON `media_asset` (`storage_key`);--> statement-breakpoint
CREATE INDEX `media_asset_uploadedById_idx` ON `media_asset` (`uploaded_by_id`);--> statement-breakpoint
CREATE INDEX `media_asset_createdAt_idx` ON `media_asset` (`created_at`);
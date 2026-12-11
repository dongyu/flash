DROP INDEX `cms_category_slug_unique`;--> statement-breakpoint
ALTER TABLE `cms_category` DROP COLUMN `slug`;--> statement-breakpoint
DROP INDEX `cms_tag_slug_unique`;--> statement-breakpoint
ALTER TABLE `cms_tag` DROP COLUMN `slug`;
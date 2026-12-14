ALTER TABLE `jobs` ADD `findings` text;--> statement-breakpoint
ALTER TABLE `jobs` ADD `findings_at` integer;--> statement-breakpoint
ALTER TABLE `quotes` ADD `created_by` text REFERENCES users(id);--> statement-breakpoint
ALTER TABLE `quotes` ADD `approved_total` real;
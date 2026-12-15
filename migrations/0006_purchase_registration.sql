ALTER TABLE `bookings` ADD `device_id` text;--> statement-breakpoint
ALTER TABLE `devices` ADD `invoice_number` text;--> statement-breakpoint
ALTER TABLE `devices` ADD `registered_at` integer;--> statement-breakpoint
ALTER TABLE `devices` ADD `registered_by` text;
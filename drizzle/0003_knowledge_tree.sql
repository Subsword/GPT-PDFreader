CREATE TABLE `topics` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`parent` text NOT NULL,
	`name` text NOT NULL,
	`locked` integer DEFAULT 0 NOT NULL,
	`revision` integer NOT NULL,
	PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
ALTER TABLE `notes` ADD `folders` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE `notes` ADD `manual` text DEFAULT '[]' NOT NULL;
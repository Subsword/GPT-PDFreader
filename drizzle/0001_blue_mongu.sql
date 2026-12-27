CREATE TABLE `categories` (
	`owner` text NOT NULL,
	`name` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`owner`, `name`)
);
--> statement-breakpoint
CREATE TABLE `library` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`subject` text NOT NULL,
	`title` text NOT NULL,
	`fingerprint` text NOT NULL,
	`pages` integer NOT NULL,
	`parts` integer NOT NULL,
	`bytes` integer NOT NULL,
	`progress` integer DEFAULT 0 NOT NULL,
	`created` integer NOT NULL,
	`completed` integer,
	PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE INDEX `shelf_by_user` ON `library` (`owner`,`completed`);
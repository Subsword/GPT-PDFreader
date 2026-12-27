CREATE TABLE `organize_items` (
	`owner` text NOT NULL,
	`job` text NOT NULL,
	`note` text NOT NULL,
	`version` integer NOT NULL,
	`ordinal` integer NOT NULL,
	`batch` text,
	`draft` text,
	`state` text NOT NULL,
	`prior` text,
	`applied` integer,
	PRIMARY KEY(`owner`, `job`, `note`)
);
--> statement-breakpoint
CREATE INDEX `by_job` ON `organize_items` (`owner`,`job`,`state`,`ordinal`);--> statement-breakpoint
CREATE TABLE `organize_jobs` (
	`owner` text NOT NULL,
	`job` text NOT NULL,
	`created` integer NOT NULL,
	`config` text NOT NULL,
	`revision` integer NOT NULL,
	`state` text NOT NULL,
	PRIMARY KEY(`owner`, `job`)
);
--> statement-breakpoint
ALTER TABLE `notes` ADD `organized` integer DEFAULT 0 NOT NULL;
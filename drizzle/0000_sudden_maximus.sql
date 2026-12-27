CREATE TABLE `notes` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`subject` text NOT NULL,
	`book` text NOT NULL,
	`topic` text NOT NULL,
	`title` text NOT NULL,
	`tags` text NOT NULL,
	`pinned` integer DEFAULT 0 NOT NULL,
	`created` integer NOT NULL,
	`updated` integer NOT NULL,
	`deleted` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`mutation` text NOT NULL,
	PRIMARY KEY(`owner`, `id`)
);
--> statement-breakpoint
CREATE INDEX `by_reader` ON `notes` (`owner`,`book`,`deleted`,`pinned`,`updated`);--> statement-breakpoint
CREATE TABLE `turns` (
	`owner` text NOT NULL,
	`note` text NOT NULL,
	`request` text NOT NULL,
	`sequence` integer NOT NULL,
	`question_id` text NOT NULL,
	`question` text NOT NULL,
	`answer` text NOT NULL,
	`page` integer NOT NULL,
	`source` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`owner`, `request`)
);
--> statement-breakpoint
CREATE INDEX `by_note` ON `turns` (`owner`,`note`,`sequence`);--> statement-breakpoint
CREATE INDEX `by_question` ON `turns` (`owner`,`question_id`);
CREATE TABLE `reader_prefs` (
	`owner` text NOT NULL,
	`key` text NOT NULL,
	`value` text NOT NULL,
	`revision` integer NOT NULL,
	PRIMARY KEY(`owner`, `key`)
);

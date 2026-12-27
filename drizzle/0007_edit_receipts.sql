CREATE TABLE `edit_receipts` (
	`owner` text NOT NULL,
	`request` text NOT NULL,
	`created` integer NOT NULL,
	`prior` text NOT NULL,
	`result` text NOT NULL,
	`undo` text DEFAULT '' NOT NULL,
	PRIMARY KEY(`owner`, `request`)
);

CREATE TABLE `shelf_trash` (
	`owner` text NOT NULL,
	`kind` text NOT NULL,
	`target` text NOT NULL,
	`deleted` integer NOT NULL,
	PRIMARY KEY(`owner`, `kind`, `target`)
);

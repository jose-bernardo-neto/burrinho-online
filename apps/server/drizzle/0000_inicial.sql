CREATE TABLE `entradas` (
	`id` text PRIMARY KEY NOT NULL,
	`tema_id` integer NOT NULL,
	FOREIGN KEY (`tema_id`) REFERENCES `temas`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `entradas_tema_idx` ON `entradas` (`tema_id`);--> statement-breakpoint
CREATE TABLE `grafias` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`entrada_id` text NOT NULL,
	`grafia` text NOT NULL,
	`ordem` integer NOT NULL,
	FOREIGN KEY (`entrada_id`) REFERENCES `entradas`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `grafias_entrada_ordem_idx` ON `grafias` (`entrada_id`,`ordem`);--> statement-breakpoint
CREATE TABLE `temas` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`nome` text NOT NULL,
	`versao_seed` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `temas_slug_unique` ON `temas` (`slug`);
CREATE TABLE `contas` (
	`id` text PRIMARY KEY NOT NULL,
	`conta_id` text NOT NULL,
	`fornecedor` text NOT NULL,
	`utilizador_id` text NOT NULL,
	`access_token` text,
	`refresh_token` text,
	`id_token` text,
	`access_token_expira_em` integer,
	`refresh_token_expira_em` integer,
	`scope` text,
	`palavra_passe` text,
	`criado_em` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`atualizado_em` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	FOREIGN KEY (`utilizador_id`) REFERENCES `utilizadores`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `contas_utilizador_idx` ON `contas` (`utilizador_id`);--> statement-breakpoint
CREATE TABLE `sessoes` (
	`id` text PRIMARY KEY NOT NULL,
	`expira_em` integer NOT NULL,
	`token` text NOT NULL,
	`criado_em` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`atualizado_em` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`ip` text,
	`user_agent` text,
	`utilizador_id` text NOT NULL,
	FOREIGN KEY (`utilizador_id`) REFERENCES `utilizadores`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `sessoes_token_unique` ON `sessoes` (`token`);--> statement-breakpoint
CREATE INDEX `sessoes_utilizador_idx` ON `sessoes` (`utilizador_id`);--> statement-breakpoint
CREATE TABLE `utilizadores` (
	`id` text PRIMARY KEY NOT NULL,
	`nome` text NOT NULL,
	`email` text NOT NULL,
	`email_verificado` integer DEFAULT false NOT NULL,
	`imagem` text,
	`anonimo` integer DEFAULT false NOT NULL,
	`criado_em` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`atualizado_em` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `utilizadores_email_unique` ON `utilizadores` (`email`);--> statement-breakpoint
CREATE TABLE `verificacoes` (
	`id` text PRIMARY KEY NOT NULL,
	`identificador` text NOT NULL,
	`valor` text NOT NULL,
	`expira_em` integer NOT NULL,
	`criado_em` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL,
	`atualizado_em` integer DEFAULT (cast(unixepoch('subsecond') * 1000 as integer)) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `verificacoes_identificador_idx` ON `verificacoes` (`identificador`);
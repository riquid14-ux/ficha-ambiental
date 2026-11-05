CREATE TABLE `leed_site_report_photos` (
	`id` int AUTO_INCREMENT NOT NULL,
	`reportId` int NOT NULL,
	`itemNumber` int NOT NULL,
	`sourceKind` enum('image','file','own') NOT NULL,
	`sourceId` int,
	`fileKey` varchar(500) NOT NULL,
	`url` text NOT NULL,
	`filename` varchar(255) NOT NULL,
	`mimeType` varchar(100) NOT NULL,
	`caption` text,
	`location` varchar(1000),
	`takenAt` bigint,
	`weekYear` int,
	`weekNumber` int,
	`measureNumber` varchar(50),
	`submissionId` int,
	`createdBy` int NOT NULL,
	`createdAt` bigint NOT NULL,
	CONSTRAINT `leed_site_report_photos_id` PRIMARY KEY(`id`),
	CONSTRAINT `leed_site_photos_item_source_uq` UNIQUE(`reportId`,`itemNumber`,`sourceKind`,`sourceId`)
);
--> statement-breakpoint
CREATE TABLE `leed_site_report_settings` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`companyId` int NOT NULL,
	`type` enum('esq','iaq') NOT NULL,
	`cadence` enum('fortnightly','monthly') NOT NULL,
	`startAt` bigint,
	`dueAt` bigint,
	`responsibleId` int,
	`mappingJson` text,
	`updatedBy` int NOT NULL,
	`updatedAt` bigint NOT NULL,
	CONSTRAINT `leed_site_report_settings_id` PRIMARY KEY(`id`),
	CONSTRAINT `leed_site_settings_scope_uq` UNIQUE(`projectId`,`companyId`,`type`)
);
--> statement-breakpoint
CREATE TABLE `leed_site_reports` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`companyId` int NOT NULL,
	`type` enum('esq','iaq') NOT NULL,
	`cadence` enum('fortnightly','monthly') NOT NULL,
	`periodStart` bigint NOT NULL,
	`periodEnd` bigint NOT NULL,
	`reportNumber` int NOT NULL,
	`status` enum('draft','finalized') NOT NULL DEFAULT 'draft',
	`revision` int NOT NULL DEFAULT 1,
	`contentJson` longtext NOT NULL,
	`copiedFromId` int,
	`createdBy` int NOT NULL,
	`updatedBy` int NOT NULL,
	`createdAt` bigint NOT NULL,
	`updatedAt` bigint NOT NULL,
	`finalizedAt` bigint,
	CONSTRAINT `leed_site_reports_id` PRIMARY KEY(`id`),
	CONSTRAINT `leed_site_reports_scope_number_uq` UNIQUE(`projectId`,`companyId`,`type`,`reportNumber`)
);
--> statement-breakpoint
CREATE INDEX `leed_site_photos_report_item_idx` ON `leed_site_report_photos` (`reportId`,`itemNumber`);--> statement-breakpoint
CREATE INDEX `leed_site_photos_key_idx` ON `leed_site_report_photos` (`fileKey`);--> statement-breakpoint
CREATE INDEX `leed_site_settings_responsible_due_idx` ON `leed_site_report_settings` (`responsibleId`,`dueAt`);--> statement-breakpoint
CREATE INDEX `leed_site_reports_scope_period_idx` ON `leed_site_reports` (`projectId`,`companyId`,`periodStart`);
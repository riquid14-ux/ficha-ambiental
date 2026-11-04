CREATE TABLE `monthly_inspection_catalog` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`number` varchar(50) NOT NULL,
	`description` text NOT NULL,
	`sectionName` varchar(500) NOT NULL,
	`linkedWeeklyMeasureId` int,
	`active` boolean NOT NULL DEFAULT true,
	`orderIndex` int NOT NULL DEFAULT 0,
	`createdBy` int NOT NULL,
	`updatedBy` int NOT NULL,
	`createdAt` bigint NOT NULL,
	`updatedAt` bigint NOT NULL,
	CONSTRAINT `monthly_inspection_catalog_id` PRIMARY KEY(`id`),
	CONSTRAINT `monthly_catalog_weekly_mapping_uq` UNIQUE(`projectId`,`linkedWeeklyMeasureId`)
);
--> statement-breakpoint
CREATE TABLE `monthly_inspection_evidence` (
	`id` int AUTO_INCREMENT NOT NULL,
	`itemId` int NOT NULL,
	`fileKey` varchar(500) NOT NULL,
	`url` text NOT NULL,
	`filename` varchar(255) NOT NULL,
	`mimeType` varchar(100) NOT NULL,
	`fileSize` int,
	`caption` text,
	`sourceEvidenceId` int,
	`sourceSubmissionId` int,
	`sourceResponseId` int,
	`sourceMeasureId` int,
	`sourceStatus` varchar(30),
	`sourceWeekYear` int,
	`sourceWeekNumber` int,
	`createdBy` int NOT NULL,
	`createdAt` bigint NOT NULL,
	CONSTRAINT `monthly_inspection_evidence_id` PRIMARY KEY(`id`),
	CONSTRAINT `monthly_evidence_item_source_uq` UNIQUE(`itemId`,`sourceEvidenceId`)
);
--> statement-breakpoint
CREATE TABLE `monthly_inspection_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`reportId` int NOT NULL,
	`catalogId` int NOT NULL,
	`numberSnapshot` varchar(50) NOT NULL,
	`descriptionSnapshot` text NOT NULL,
	`sectionNameSnapshot` varchar(500) NOT NULL,
	`orderIndexSnapshot` int NOT NULL DEFAULT 0,
	`status` enum('C','NC','NA','pendente') NOT NULL DEFAULT 'pendente',
	`comment` text,
	`updatedBy` int NOT NULL,
	`updatedAt` bigint NOT NULL,
	CONSTRAINT `monthly_inspection_items_id` PRIMARY KEY(`id`),
	CONSTRAINT `monthly_item_report_catalog_uq` UNIQUE(`reportId`,`catalogId`)
);
--> statement-breakpoint
CREATE TABLE `monthly_inspection_reports` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`year` int NOT NULL,
	`month` int NOT NULL,
	`status` enum('draft','finalized') NOT NULL DEFAULT 'draft',
	`revision` int NOT NULL DEFAULT 1,
	`conclusion` text,
	`ownerId` int,
	`dueAt` bigint,
	`createdBy` int NOT NULL,
	`updatedBy` int NOT NULL,
	`finalizedBy` int,
	`createdAt` bigint NOT NULL,
	`updatedAt` bigint NOT NULL,
	`finalizedAt` bigint,
	CONSTRAINT `monthly_inspection_reports_id` PRIMARY KEY(`id`),
	CONSTRAINT `monthly_report_project_month_uq` UNIQUE(`projectId`,`year`,`month`)
);
--> statement-breakpoint
CREATE TABLE `monthly_inspection_revisions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`reportId` int NOT NULL,
	`revision` int NOT NULL,
	`snapshotJson` mediumtext NOT NULL,
	`finalizedBy` int NOT NULL,
	`finalizedAt` bigint NOT NULL,
	CONSTRAINT `monthly_inspection_revisions_id` PRIMARY KEY(`id`),
	CONSTRAINT `monthly_revision_report_revision_uq` UNIQUE(`reportId`,`revision`)
);
--> statement-breakpoint
CREATE TABLE `reporting_requirements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`kind` enum('weekly_gc','weekly_kpi','monthly_inspection','waste','custom') NOT NULL,
	`companyId` int,
	`ownerId` int,
	`label` varchar(255) NOT NULL,
	`active` boolean NOT NULL DEFAULT true,
	`dueDay` int NOT NULL DEFAULT 10,
	`graceDays` int NOT NULL DEFAULT 0,
	`cadence` enum('weekly','monthly','one_off') NOT NULL DEFAULT 'monthly',
	`startAt` bigint NOT NULL,
	`endAt` bigint,
	`expectedCount` int NOT NULL DEFAULT 1,
	`createdBy` int NOT NULL,
	`updatedBy` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `reporting_requirements_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `rdcd_reports` ADD `sourceType` enum('legacy_weekly','monthly_inspection') DEFAULT 'legacy_weekly' NOT NULL;--> statement-breakpoint
ALTER TABLE `rdcd_reports` ADD `startMonth` varchar(7);--> statement-breakpoint
ALTER TABLE `rdcd_reports` ADD `endMonth` varchar(7);--> statement-breakpoint
ALTER TABLE `rdcd_reports` ADD `monthlyReportIdsJson` text;--> statement-breakpoint
CREATE INDEX `monthly_catalog_project_order_idx` ON `monthly_inspection_catalog` (`projectId`,`active`,`orderIndex`);--> statement-breakpoint
CREATE INDEX `monthly_evidence_file_key_idx` ON `monthly_inspection_evidence` (`fileKey`);--> statement-breakpoint
CREATE INDEX `monthly_report_owner_due_idx` ON `monthly_inspection_reports` (`ownerId`,`dueAt`);--> statement-breakpoint
CREATE INDEX `reporting_requirements_project_kind_idx` ON `reporting_requirements` (`projectId`,`kind`,`active`);--> statement-breakpoint
CREATE INDEX `reporting_requirements_owner_idx` ON `reporting_requirements` (`ownerId`);
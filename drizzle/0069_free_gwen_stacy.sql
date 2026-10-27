CREATE TABLE `leed_tasks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`certificationId` int NOT NULL,
	`creditId` int,
	`lifecycleStage` enum('strategy','design','procurement','construction','commissioning','submission') NOT NULL,
	`title` varchar(500) NOT NULL,
	`description` text,
	`status` enum('not_started','in_progress','blocked','done','not_applicable') NOT NULL DEFAULT 'not_started',
	`cadence` enum('one_off','biweekly','monthly','quarterly','on_change') NOT NULL DEFAULT 'one_off',
	`dueAt` bigint,
	`responsibleName` varchar(255),
	`externalSystem` enum('manual','acc','sharepoint','bms','other') NOT NULL DEFAULT 'manual',
	`externalReferenceUrl` text,
	`externalReferenceLabel` varchar(255),
	`createdBy` int NOT NULL,
	`createdByName` varchar(255),
	`completedAt` bigint,
	`completedBy` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `leed_tasks_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `leed_materials` ADD `recordStatus` enum('installed','proposed','to_verify') DEFAULT 'to_verify' NOT NULL;--> statement-breakpoint
ALTER TABLE `leed_materials` ADD `quantity` varchar(100);--> statement-breakpoint
ALTER TABLE `leed_materials` ADD `quantityUnit` varchar(40);--> statement-breakpoint
ALTER TABLE `leed_materials` ADD `sourceSystem` varchar(80);--> statement-breakpoint
ALTER TABLE `leed_materials` ADD `sourceReferenceUrl` text;--> statement-breakpoint
CREATE INDEX `leed_tasks_certification_stage_idx` ON `leed_tasks` (`certificationId`,`lifecycleStage`);--> statement-breakpoint
CREATE INDEX `leed_tasks_certification_status_idx` ON `leed_tasks` (`certificationId`,`status`);--> statement-breakpoint
CREATE INDEX `leed_tasks_credit_idx` ON `leed_tasks` (`creditId`);--> statement-breakpoint
CREATE INDEX `leed_tasks_due_idx` ON `leed_tasks` (`dueAt`);

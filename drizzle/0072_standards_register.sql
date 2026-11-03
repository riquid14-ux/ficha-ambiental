CREATE TABLE `standards_register` (
	`id` int AUTO_INCREMENT NOT NULL,
	`projectId` int NOT NULL,
	`kind` enum('planning','permit','obligation','grid','radar') NOT NULL,
	`title` varchar(255) NOT NULL,
	`status` enum('planned','in_progress','under_review','confirmed','not_applicable') NOT NULL DEFAULT 'planned',
	`jurisdiction` enum('PT','EU','UK') NOT NULL,
	`authority` varchar(255),
	`legalReference` varchar(1000),
	`sourceUrl` text,
	`dossierId` varchar(120),
	`linkedIsoIdsJson` text,
	`responsible` varchar(255),
	`dueAt` bigint,
	`nextReviewAt` bigint,
	`decision` text,
	`notes` text,
	`capacityMw` double,
	`capacityKind` enum('none','requested','confirmed') NOT NULL DEFAULT 'none',
	`createdBy` int NOT NULL,
	`reviewedBy` int,
	`reviewedAt` bigint,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `standards_register_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `standards_register_project_kind_idx` ON `standards_register` (`projectId`,`kind`);
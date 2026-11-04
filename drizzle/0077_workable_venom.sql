CREATE TABLE `standards_training_completions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`courseId` int NOT NULL,
	`userId` int NOT NULL,
	`courseVersion` int NOT NULL,
	`titleSnapshot` varchar(255) NOT NULL,
	`nameSnapshot` text,
	`emailSnapshot` varchar(320),
	`ackStatement` text NOT NULL,
	`completedAt` bigint NOT NULL,
	CONSTRAINT `standards_training_completions_id` PRIMARY KEY(`id`),
	CONSTRAINT `standards_training_completions_actor_version_uq` UNIQUE(`userId`,`courseId`,`courseVersion`)
);
--> statement-breakpoint
CREATE TABLE `standards_training_courses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`title` varchar(255) NOT NULL,
	`description` text NOT NULL,
	`standardIdsJson` text NOT NULL,
	`requirementRefsJson` text NOT NULL,
	`requiredTopicsJson` text NOT NULL,
	`extractedTopicsJson` mediumtext NOT NULL,
	`presentationFileKey` varchar(500) NOT NULL,
	`fileName` varchar(255) NOT NULL,
	`mimeType` varchar(120) NOT NULL,
	`version` int NOT NULL DEFAULT 1,
	`digest` varchar(64) NOT NULL,
	`published` boolean NOT NULL DEFAULT false,
	`createdBy` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `standards_training_courses_id` PRIMARY KEY(`id`),
	CONSTRAINT `standards_training_courses_file_key_uq` UNIQUE(`presentationFileKey`)
);
--> statement-breakpoint
CREATE TABLE `standards_training_progress` (
	`courseId` int NOT NULL,
	`userId` int NOT NULL,
	`version` int NOT NULL,
	`topicsReadJson` text NOT NULL,
	`acknowledgedAt` bigint,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `standards_training_progress_actor_version_uq` UNIQUE(`userId`,`courseId`,`version`)
);
--> statement-breakpoint
ALTER TABLE `standards_plans` ADD `selected` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `standards_plans` ADD `mandatory` boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE `standards_plans` ADD `plannedStartAt` bigint;--> statement-breakpoint
CREATE INDEX `standards_training_completions_completed_idx` ON `standards_training_completions` (`completedAt`,`id`);--> statement-breakpoint
CREATE INDEX `standards_training_courses_published_idx` ON `standards_training_courses` (`published`);
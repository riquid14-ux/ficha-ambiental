CREATE TABLE `standards_plans` (
	`id` int AUTO_INCREMENT NOT NULL,
	`scopeKey` varchar(80) NOT NULL DEFAULT 'corporate',
	`standardId` varchar(80) NOT NULL,
	`mode` enum('now','year','date','unscheduled') NOT NULL,
	`targetYear` int,
	`targetAt` bigint,
	`responsible` varchar(255),
	`notes` text,
	`startedAt` bigint,
	`updatedBy` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `standards_plans_id` PRIMARY KEY(`id`),
	CONSTRAINT `standards_plans_scope_standard_uq` UNIQUE(`scopeKey`,`standardId`)
);

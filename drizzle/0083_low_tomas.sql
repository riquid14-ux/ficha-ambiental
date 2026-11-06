CREATE TABLE `gamma_workbook_editions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(160) NOT NULL,
	`documentJson` mediumtext NOT NULL,
	`revision` int NOT NULL DEFAULT 0,
	`updatedAt` bigint NOT NULL,
	`updatedBy` int NOT NULL,
	`appliedAt` bigint,
	CONSTRAINT `gamma_workbook_editions_id` PRIMARY KEY(`id`)
);

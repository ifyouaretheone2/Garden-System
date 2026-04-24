const { z } = require("zod");

const PlotSchema = z.object({
  name: z.string().trim().min(1).max(40),
  areaM2: z.coerce.number().finite().positive().max(99999),
  location: z.string().trim().max(60).optional().default(""),
});

const CropSchema = z.object({
  name: z.string().trim().min(1).max(40),
  plotId: z.string().trim().min(1),
  variety: z.string().trim().max(40).optional().default(""),
  plantedAt: z.string().trim().min(1),
  note: z.string().trim().max(200).optional().default(""),
});

const TaskSchema = z.object({
  title: z.string().trim().min(1).max(60),
  dueDate: z.string().trim().min(1),
  plotId: z.string().trim().min(1).nullable().optional(),
  cropId: z.string().trim().min(1).nullable().optional(),
  done: z.coerce.boolean().optional().default(false),
});

const HarvestSchema = z.object({
  cropId: z.string().trim().min(1),
  harvestedAt: z.string().trim().min(1),
  amountKg: z.coerce.number().finite().positive().max(99999),
  note: z.string().trim().max(200).optional().default(""),
});

module.exports = { PlotSchema, CropSchema, TaskSchema, HarvestSchema };


// Schema parts shared by the modules' routes.
export const uuid = {
  type: 'string',
  pattern: '^[0-9a-fA-F]{8}-([0-9a-fA-F]{4}-){3}[0-9a-fA-F]{12}$',
} as const;

export const idParams = { type: 'object', required: ['id'], properties: { id: uuid } } as const;

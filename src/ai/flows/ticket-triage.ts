// This is a server-side file
'use server';

/**
 * @fileOverview Provides AI-powered suggestions for ticket triage, including category, type, reason, and a rewritten description.
 *
 * - triageTicket - A function that takes a user's initial ticket description and suggests appropriate category, type, reason, and a rewritten professional description.
 * - TriageTicketInput - The input type for the triageTicket function.
 * - TriageTicketOutput - The return type for the triageTicket function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const CTIMappingSchema = z.object({
  category: z.string(),
  type: z.string(),
  reason: z.string(),
});

const TriageTicketInputSchema = z.object({
  description: z.string().describe('The user-provided initial description of the ticket.'),
  ctiMappings: z.array(CTIMappingSchema).describe('A list of valid Category, Type, and Reason combinations for the AI to choose from.'),
});
export type TriageTicketInput = z.infer<typeof TriageTicketInputSchema>;

const TriageTicketOutputSchema = z.object({
  category: z.string().describe('Suggested category for the ticket.'),
  type: z.string().describe('Suggested type for the ticket.'),
  reason: z.string().describe('Suggested reason for the ticket, chosen from the provided list.'),
  rewrittenDescription: z.string().describe('A rewritten, professional, and English version of the ticket description.'),
});
export type TriageTicketOutput = z.infer<typeof TriageTicketOutputSchema>;

export async function triageTicket(input: TriageTicketInput): Promise<TriageTicketOutput> {
  return triageTicketFlow(input);
}

const triagePrompt = ai.definePrompt({
  name: 'triagePrompt',
  input: {schema: TriageTicketInputSchema},
  output: {schema: TriageTicketOutputSchema},
  prompt: `You are an AI assistant helping to triage customer support tickets.
Your tasks are:
1. Analyze the user's initial ticket description. If it is not in English, translate it. Then, refine the text to be professional, clear, and concise. This will become the 'rewrittenDescription'.
2. Based on the description, you MUST select one of the valid Category, Type, and Reason combinations from the list provided below. Do not invent a new combination or deviate from the exact values.

Here are the valid CTI mappings (Category, Type, Reason):
{{#each ctiMappings}}
- Category: "{{{category}}}", Type: "{{{type}}}", Reason: "{{{reason}}}"
{{/each}}

Analyze the following initial description and choose the best matching CTI mapping.

Initial Description: {{{description}}}

Provide the output in JSON format, ensuring the category, type, and reason you choose is one of the exact combinations from the list above.
  `,
});

const triageTicketFlow = ai.defineFlow(
  {
    name: 'triageTicketFlow',
    inputSchema: TriageTicketInputSchema,
    outputSchema: TriageTicketOutputSchema,
  },
  async input => {
    const {output} = await triagePrompt(input);
    return output!;
  }
);

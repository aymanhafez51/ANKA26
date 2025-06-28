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

const TriageTicketInputSchema = z.object({
  description: z.string().describe('The user-provided initial description of the ticket.'),
  reasons: z.array(z.string()).describe('A list of valid reasons for the AI to choose from.'),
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
1. Analyze the user's initial description. If it is not in English, translate it. Then, refine the text to be professional, clear, and concise. This will be the 'rewrittenDescription'.
2. Based on the description, suggest a category, type, and a reason for the ticket.
3. The 'reason' MUST be one of the following exact values. Do not invent a new one.

Available reasons:
{{#each reasons}}
- {{{this}}}
{{/each}}

Initial Description: {{{description}}}

Provide the output in JSON format.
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
```
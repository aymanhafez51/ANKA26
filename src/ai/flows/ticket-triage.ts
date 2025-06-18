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
});
export type TriageTicketInput = z.infer<typeof TriageTicketInputSchema>;

const TriageTicketOutputSchema = z.object({
  category: z.string().describe('Suggested category for the ticket.'),
  type: z.string().describe('Suggested type for the ticket.'),
  reason: z.string().describe('Suggested reason for the ticket.'),
  rewrittenDescription: z.string().describe('A rewritten, professional version of the ticket description.'),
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
  Based on the user's initial description, suggest a category, type, and reason for the ticket.
  Also, rewrite the description to be more professional and clear.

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

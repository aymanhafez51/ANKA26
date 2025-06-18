'use client';

import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Textarea } from '@/components/ui/textarea';
import { Label } from '@/components/ui/label';
import { Loader2, Sparkles, Wand2 } from 'lucide-react';
import { triageTicket, type TriageTicketOutput } from '@/ai/flows/ticket-triage';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';

interface AiTriageProps {
  initialDescription: string;
  onApplySuggestions: (suggestions: TriageTicketOutput) => void;
}

export function AiTriage({ initialDescription, onApplySuggestions }: AiTriageProps) {
  const [isLoading, setIsLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<TriageTicketOutput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { toast } = useToast();

  const handleGetSuggestions = async () => {
    if (!initialDescription.trim()) {
      setError('Please provide an initial description to get AI suggestions.');
      return;
    }
    setIsLoading(true);
    setError(null);
    setSuggestions(null);
    try {
      const result = await triageTicket({ description: initialDescription });
      setSuggestions(result);
    } catch (err) {
      console.error('AI Triage Error:', err);
      setError('Failed to get AI suggestions. Please try again.');
      toast({
        title: "AI Triage Error",
        description: "Could not fetch suggestions from AI. Check console for details.",
        variant: "destructive",
      });
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Card className="w-full shadow-md">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Sparkles className="h-6 w-6 text-primary" />
          AI-Powered Triage
        </CardTitle>
        <CardDescription>
          Get AI suggestions for category, type, reason, and a rewritten description based on the initial problem description.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <Button onClick={handleGetSuggestions} disabled={isLoading || !initialDescription.trim()} className="w-full">
          {isLoading ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          ) : (
            <Wand2 className="mr-2 h-4 w-4" />
          )}
          {isLoading ? 'Getting Suggestions...' : 'Get AI Suggestions'}
        </Button>

        {error && (
          <Alert variant="destructive">
            <AlertTitle>Error</AlertTitle>
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {suggestions && (
          <div className="space-y-4 p-4 border rounded-md bg-secondary/30">
            <h4 className="font-semibold text-lg">AI Suggestions:</h4>
            <div>
              <Label>Suggested Category:</Label>
              <p className="text-sm p-2 bg-background rounded-md">{suggestions.category}</p>
            </div>
            <div>
              <Label>Suggested Type:</Label>
              <p className="text-sm p-2 bg-background rounded-md">{suggestions.type}</p>
            </div>
            <div>
              <Label>Suggested Reason:</Label>
              <p className="text-sm p-2 bg-background rounded-md">{suggestions.reason}</p>
            </div>
            <div>
              <Label>Rewritten Description:</Label>
              <Textarea value={suggestions.rewrittenDescription} readOnly rows={5} className="bg-background" />
            </div>
          </div>
        )}
      </CardContent>
      {suggestions && (
        <CardFooter>
          <Button onClick={() => onApplySuggestions(suggestions)} className="w-full" variant="outline">
            Apply Suggestions to Form
          </Button>
        </CardFooter>
      )}
    </Card>
  );
}
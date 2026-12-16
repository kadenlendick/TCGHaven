import { useEffect, useRef, useState } from "react";
import { parseQuery, searchCards } from "./tcgdex";
import type { BriefCard } from "./types";

export function useCardSearch(query: string) {
  const [results, setResults] = useState<BriefCard[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const ticket = useRef(0);

  useEffect(() => {
    const text = query.trim();
    if (text.length < 2 || !parseQuery(text).name) {
      setResults([]);
      setError("");
      return;
    }
    const mine = ++ticket.current;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const next = await searchCards(text);
        if (mine === ticket.current) {
          setResults(next);
          setError("");
        }
      } catch {
        if (mine === ticket.current) {
          setError("Couldn't reach the card database. Check your connection and try again.");
        }
      } finally {
        if (mine === ticket.current) setLoading(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  return { results, loading, error };
}

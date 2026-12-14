import { useQuery } from "@tanstack/react-query";
import { type FeedbackFilter, feedbackListQuery, feedbackNumbersQuery } from "../../shared/ai-feedback.service";
import { filterOptions } from "./ai-feedback.schema";

/** The feedback list for the filters, and the numbers over the same days. No markup. */
export function useAiFeedback(filter: FeedbackFilter) {
  const list = useQuery(feedbackListQuery(filter));
  const numbers = useQuery(feedbackNumbersQuery(filter.from, filter.to));
  const page = list.data;
  return {
    list,
    numbers,
    options: filterOptions(numbers.data),
    pages: page ? Math.max(1, Math.ceil(page.total / page.pageSize)) : 1,
  };
}

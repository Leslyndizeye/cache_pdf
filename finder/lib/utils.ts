type ClassValue = string | false | null | undefined;
type ClassValueOrCallback<State> = ClassValue | ((state: State) => string | undefined);

function joinClasses(values: ClassValue[]) {
  return values.filter(Boolean).join(" ");
}

/** Joins classes and preserves Base UI's state-aware className callbacks. */
export function cn(...values: ClassValue[]): string;
export function cn<State>(...values: ClassValueOrCallback<State>[]): string | ((state: State) => string | undefined);
export function cn(...values: Array<ClassValue | ((state: any) => string | undefined)>) {
  if (values.some((value) => typeof value === "function")) {
    return (state: any) => joinClasses(values.map((value) => typeof value === "function" ? value(state) : value));
  }
  return joinClasses(values as ClassValue[]);
}

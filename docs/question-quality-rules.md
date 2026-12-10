# Question quality rules

Rules for a practice question on SecurityCertPrep. The deterministic checker handles shape (schema, answer index, duplicates, encoding). This rubric is for the AI review of questions a pull request adds or edits. A question passes only when every rule holds.

The exam's name, organization, outline note, and domains are included with the question. Judge it against that exam, not against a different certification.

## Single unambiguous correct answer

Exactly one option is the best answer for a prepared candidate sitting that exam. Another option must not be equally defensible. "All of the above" and "none of the above" are not acceptable choices. The keyed index must be the option the explanation defends.

## Explanation and trap

The explanation says why the keyed option is right and why the strongest distractor is wrong. It has to add that reason; repeating the correct option is not an explanation. The trap names the tempting wrong idea in plain language. A one-line or two-line explanation can pass when it actually teaches the distinction.

## Domain and current exam version

The domain number matches a domain of this exam's outline, and the topic sits in that domain. The facts and the emphasis match the outline version named in the exam's outline note (for example a Security+ item is SY0-801, not a retired exam). An item that would have been right under an older outline but is wrong or out of scope now fails.

## Original wording

The question is written in its own words. It is not copied or closely paraphrased from an official exam, official practice test, study guide, review manual, course bank, or an exam dump. A stem that uses a distinctive phrase from those sources fails even when the surrounding words were changed. Short factual names (AES, ALE, NIST SP 800-207, a port number) are fine.

## Plausible distractors

Each wrong option is a mistake a candidate really makes: a nearby concept, the right action done too early, or the technical fix when the exam wants the management decision. Distractors are similar in length and tone to the correct option. A joke, an impossible claim, or a duplicate of another option fails.

## No factual errors

The stem, the keyed answer, the explanation, and the trap are accurate for the current public standard or framework they rely on. Invented numbers in a worked calculation must follow the formula. If a claim is outdated or you cannot tell whether it is true, the verdict is borderline rather than pass.

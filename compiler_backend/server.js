const express = require("express");
const cors = require("cors");
const fs = require("fs");
const path = require("path");
const { exec } = require("child_process");
const { v4: uuid } = require("uuid");

const app = express();

app.use(cors());
app.use(express.json());
app.use("/api/auth", require("./auth").router); // student/teacher login + register
const { accountFromRequest } = require("./auth");
const insights = require("./insights");
app.use("/api", insights.router); // activity tracking + teacher dashboard
app.use("/api/lam", require("./chat").router); // "Ask Mr. Lam" AI chat

/** Remember a lab run for the teacher dashboard (only when the student is logged in). */
function recordLabRun(req, ok, evaluation) {
  try {
    const who = accountFromRequest(req);
    if (who && who.role === "student") {
      insights.logLabRun(who.id, req.body && req.body.title, ok, evaluation);
    }
  } catch (e) {
    console.error("lab tracking:", e.message);
  }
}

const TEMP = path.join(__dirname, "temp");

if (!fs.existsSync(TEMP)) {
  fs.mkdirSync(TEMP);
}

/*
|--------------------------------------------------------------------------
| EXPERIMENT DATA
|--------------------------------------------------------------------------
*/

const experimentData = {
  "Insert / Delete an element from Array": {
    keywords: ["array", "insert", "delete", "position", "index"],
    hints: [
      "Think about how an array stores elements using indexes.",
      "For insertion, consider what must happen to existing elements to make space. For deletion, consider how the remaining elements should move.",
      "Try traversing the array from the required position and shifting elements before placing or removing the target element.",
    ],
  },

  "Read & Display Array Elements": {
    keywords: ["array", "display", "print", "for"],
    hints: [
      "An array contains multiple elements. How can you visit each element one by one?",
      "Think about using a loop that starts at the first index and continues until the last element.",
      "Use the array index inside a loop and print each element during every iteration.",
    ],
  },

  "Search an element in Array": {
    keywords: ["array", "search", "find", "index"],
    hints: [
      "You need to compare the value you are looking for with the elements of the array.",
      "Traverse the array and compare each element with the target value.",
      "Use a loop with a condition that checks whether array[i] matches the value being searched for. Also consider the case where no match exists.",
    ],
  },

  "Merge Two Arrays": {
    keywords: ["array", "merge"],
    hints: [
      "You have two separate arrays. Think about how their elements can be placed into one larger array.",
      "The first array can occupy the beginning of the result, followed by the elements of the second array.",
      "Use separate traversal logic for both arrays and maintain a position/index in the merged array.",
    ],
  },

  "Implement Stack using Arrays": {
    keywords: ["stack", "array", "push", "pop", "top"],
    hints: [
      "A stack follows the LIFO principle: Last In, First Out.",
      "Think about maintaining a variable that represents the top of the stack.",
      "For push, add an element at the top and update the top position. For pop, remove the top element and update the position.",
    ],
  },

  "Evaluate Postfix Expression": {
    keywords: ["postfix", "stack", "push", "pop"],
    hints: [
      "Postfix expressions are naturally evaluated using a stack.",
      "Read the expression from left to right. Operands are pushed onto the stack, while operators use values from the stack.",
      "When an operator appears, pop the required operands, perform the operation in the correct order, and push the result back.",
    ],
  },

  "Convert Infix to Postfix": {
    keywords: ["infix", "postfix", "stack", "operator"],
    hints: [
      "Think about how operators and operands are treated differently during conversion.",
      "A stack can temporarily hold operators while operands can be added directly to the output.",
      "Use operator precedence to decide when operators should be popped from the stack and added to the postfix expression.",
    ],
  },

  "Implement Queue using Arrays": {
    keywords: ["queue", "array", "enqueue", "dequeue", "front", "rear"],
    hints: [
      "A queue follows FIFO: First In, First Out.",
      "Think about maintaining two positions: one for the front and one for the rear.",
      "Enqueue adds an element at the rear, while dequeue removes an element from the front. Handle empty and full conditions as well.",
    ],
  },

  "Stack using Two Queues": {
    keywords: ["stack", "queue", "push", "pop"],
    hints: [
      "You need to reproduce stack behavior using queue operations.",
      "Since a queue is FIFO but a stack is LIFO, think about rearranging the elements between the two queues.",
      "During push or pop, move elements between the queues so that the element that should behave like the stack's top is accessible first.",
    ],
  },

  "Double Ended Queue (Deque)": {
    keywords: ["deque", "queue", "front", "rear"],
    hints: [
      "A deque allows operations at both ends of the data structure.",
      "Think about separate operations for insertion and deletion at the front as well as at the rear.",
      "Maintain front and rear positions and update them correctly for insert-front, insert-rear, delete-front, and delete-rear operations.",
    ],
  },

  "Singly Linked List": {
    keywords: ["linked", "node", "next", "head"],
    hints: [
      "A linked list is made up of nodes connected through pointers.",
      "Each node needs to store data and a pointer to the next node.",
      "Start with a head pointer and connect each new node to the next node using the next pointer. Remember to handle an empty list.",
    ],
  },

  "Doubly Linked List": {
    keywords: ["linked", "node", "next", "prev", "previous"],
    hints: [
      "A doubly linked list allows traversal in both directions.",
      "Each node needs two links: one to the next node and one to the previous node.",
      "When inserting or deleting a node, update both next and previous pointers so that the chain remains connected in both directions.",
    ],
  },

  "Hashing – Linear Probing": {
    keywords: ["hash", "linear", "probe", "collision"],
    hints: [
      "Hashing maps a key to a position in a table using a hash function.",
      "A collision occurs when two keys map to the same position. Linear probing checks subsequent positions.",
      "If the calculated position is occupied, check the next position, then the next, continuing with wrap-around when necessary.",
    ],
  },

  "Hashing – Quadratic Probing": {
    keywords: ["hash", "quadratic", "probe", "collision"],
    hints: [
      "Quadratic probing is another strategy for resolving hash collisions.",
      "Instead of checking consecutive positions, the probe distance grows quadratically.",
      "For a collision at index h, try positions based on h + 1², h + 2², h + 3², and so on, using modulo table size.",
    ],
  },

  "Graph Traversal – BFS": {
    keywords: ["graph", "bfs", "queue", "visited"],
    hints: [
      "Breadth First Search explores a graph level by level.",
      "Which data structure follows the order required for BFS? Think about FIFO.",
      "Use a queue and a visited array/set. Add the starting vertex, repeatedly remove the front vertex, and enqueue its unvisited neighbors.",
    ],
  },

  "Graph Traversal – DFS": {
    keywords: ["graph", "dfs", "stack", "visited", "recursion"],
    hints: [
      "Depth First Search explores as far as possible before backtracking.",
      "DFS can be implemented using either recursion or an explicit stack.",
      "Mark a vertex as visited, explore one unvisited neighbor deeply, and continue until there are no more unvisited neighbors before backtracking.",
    ],
  },
};

/*
|--------------------------------------------------------------------------
| NORMALIZATION
|--------------------------------------------------------------------------
*/

function normalize(text) {
  return (text || "").toLowerCase();
}

/*
|--------------------------------------------------------------------------
| EXPERIMENT EVALUATOR
|--------------------------------------------------------------------------
*/

function evaluateExperiment(title, code, stdout) {
  const normalizedCode = normalize(code);
  const experiment = experimentData[title];

  if (!experiment) {
    return {
      status: "not_evaluated",
      score: null,
      message: "Program executed successfully.",
      details:
        "Execution completed successfully. Experiment-specific evaluation is not available yet.",
      hints: [
        "Review the requirements of the assigned experiment.",
        "Check whether your implementation uses the required data structure.",
        "Test your program with different inputs and edge cases.",
      ],
    };
  }

  /*
  |--------------------------------------------------------------------------
  | ARRAY INSERT / DELETE
  |--------------------------------------------------------------------------
  */

  if (title === "Insert / Delete an element from Array") {
    const hasArray =
      /\b(int|float|double|char)\s+\w+\s*(\[[^\]]*\])+/i.test(code);

    const hasLoop =
      normalizedCode.includes("for") ||
      normalizedCode.includes("while");

    const hasPosition =
      normalizedCode.includes("pos") ||
      normalizedCode.includes("position") ||
      normalizedCode.includes("index");

    const hasInsertDelete =
      normalizedCode.includes("insert") ||
      normalizedCode.includes("delete") ||
      normalizedCode.includes("shift");

    const helloWorld =
      normalizedCode.includes("hello world");

    if (helloWorld && !hasArray) {
      return {
        status: "wrong",
        score: 0,
        message:
          "The submitted program does not address the assigned task.",
        details:
          "Although the program executes successfully, it does not implement array insertion or deletion.",
        hints: experiment.hints,
      };
    }

    if (!hasArray) {
      return {
        status: "wrong",
        score: 1,
        message: "An array has not been implemented.",
        details:
          "The assigned task requires an array-based insertion or deletion operation.",
        hints: experiment.hints,
      };
    }

    if (!hasLoop && !hasPosition) {
      return {
        status: "partial",
        score: 3,
        message:
          "The array is present, but the required operation is incomplete.",
        details:
          "Your program declares an array but does not clearly implement the required insertion or deletion process.",
        hints: experiment.hints,
      };
    }

    if (hasArray && hasLoop && hasPosition && hasInsertDelete) {
      return {
        status: "review",
        score: 8,
        message: "The main approach appears appropriate.",
        details:
          "Your code contains the expected array, traversal, and position-based logic. Test boundary cases to confirm correctness.",
        hints: experiment.hints,
      };
    }

    return {
      status: "partial",
      score: 5,
      message:
        "The solution is partially aligned with the assigned task.",
      details:
        "Some relevant array logic is present, but the required operation could not be fully identified.",
      hints: experiment.hints,
    };
  }

  /*
  |--------------------------------------------------------------------------
  | GENERIC EVALUATION
  |--------------------------------------------------------------------------
  */

  const matchedKeywords = experiment.keywords.filter(
    (keyword) =>
      normalizedCode.includes(keyword.toLowerCase())
  );

  const keywordScore =
    matchedKeywords.length / experiment.keywords.length;

  const hasLoop =
    normalizedCode.includes("for") ||
    normalizedCode.includes("while");

  const helloWorld =
    normalizedCode.includes("hello world");

  if (
    helloWorld &&
    matchedKeywords.length === 0
  ) {
    return {
      status: "wrong",
      score: 0,
      message:
        "The submitted program does not address the assigned task.",
      details:
        "The program executes successfully, but its implementation does not correspond to the required data structure or algorithm.",
      hints: experiment.hints,
    };
  }

  if (keywordScore < 0.25) {
    return {
      status: "wrong",
      score: 2,
      message:
        "The program is not sufficiently related to the assigned experiment.",
      details:
        "Some code may execute correctly, but the required data structure or algorithm has not been meaningfully implemented.",
      hints: experiment.hints,
    };
  }

  if (
    keywordScore < 0.6 ||
    (!hasLoop && matchedKeywords.length < 2)
  ) {
    return {
      status: "partial",
      score: 5,
      message:
        "The solution is partially aligned with the assigned task.",
      details:
        "Your code contains some relevant concepts, but additional logic is required to fully implement the experiment.",
      hints: experiment.hints,
    };
  }

  if (keywordScore >= 0.6) {
    return {
      status: "review",
      score: 8,
      message:
        "The implementation appears aligned with the assigned task.",
      details:
        "Your code contains the main concepts expected for this experiment. Test it carefully with different inputs and edge cases.",
      hints: experiment.hints,
    };
  }

  return {
    status: "partial",
    score: 4,
    message:
      "Review your implementation against the experiment requirements.",
    details:
      "The program executed, but its implementation could not be confidently verified.",
    hints: experiment.hints,
  };
}

/*
|--------------------------------------------------------------------------
| RUN CODE
|--------------------------------------------------------------------------
*/

app.post("/api/run", async (req, res) => {
  const { code, input, title } = req.body;

  if (!code) {
    return res.status(400).json({
      success: false,
      compileError: "No code was provided.",
    });
  }

  const id = uuid();

  const cFile = path.join(TEMP, `${id}.c`);
  const exeFile = path.join(TEMP, `${id}.exe`);
  const inputFile = path.join(TEMP, `${id}.txt`);

  try {
    fs.writeFileSync(cFile, code);
    fs.writeFileSync(inputFile, input || "");

    exec(
      `gcc "${cFile}" -o "${exeFile}"`,
      (compileError, stdout, stderr) => {
        if (compileError) {
          cleanupFiles([
            cFile,
            exeFile,
            inputFile,
          ]);

          recordLabRun(req, false, null);
          return res.json({
            success: false,
            compileError:
              stderr ||
              compileError.message ||
              "Compilation failed.",
          });
        }

        exec(
          `"${exeFile}" < "${inputFile}"`,
          {
            timeout: 3000,
          },
          (runError, out, err) => {
            if (runError) {
              cleanupFiles([
                cFile,
                exeFile,
                inputFile,
              ]);

              recordLabRun(req, false, null);
              return res.json({
                success: false,
                runtimeError:
                  err ||
                  runError.message ||
                  "Program terminated unexpectedly.",
              });
            }

            const evaluation =
              evaluateExperiment(
                title,
                code,
                out
              );

            cleanupFiles([
              cFile,
              exeFile,
              inputFile,
            ]);

            recordLabRun(req, true, evaluation);
            return res.json({
              success: true,
              stdout: out,
              stderr: err,
              evaluation,
            });
          }
        );
      }
    );
  } catch (error) {
    cleanupFiles([
      cFile,
      exeFile,
      inputFile,
    ]);

    return res.status(500).json({
      success: false,
      error: error.message,
    });
  }
});

/*
|--------------------------------------------------------------------------
| CLEANUP
|--------------------------------------------------------------------------
*/

function cleanupFiles(files) {
  files.forEach((file) => {
    try {
      if (fs.existsSync(file)) {
        fs.unlinkSync(file);
      }
    } catch (error) {
      console.error(
        "Cleanup error:",
        error.message
      );
    }
  });
}

/*
|--------------------------------------------------------------------------
| START SERVER
|--------------------------------------------------------------------------
*/
const PORT = process.env.PORT || 5000;

app.get("/health", (req, res) => {
  res.json({
    success: true,
    message: "LAMcode backend is running"
  });
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Compiler running on port ${PORT}`);
});
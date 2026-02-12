function toCppLiteral(val) {
    if (val === null || val === undefined) return '0';
    if (Array.isArray(val)) {
        if (val.length === 0) return '{}';
        const cppElements = val.map(toCppLiteral).join(', ');
        return `{${cppElements}}`;
    }
    if (typeof val === 'string') return `"${val}"`;
    if (typeof val === 'boolean') return val ? 'true' : 'false';
    return val.toString();
}

function generateCppDriver(userCode, testCases) {
    let mainBody = `
    Solution sol;
    int passed = 0;
    int total = ${testCases.length};
    `;

    testCases.forEach((tc, idx) => {
        const args = tc.input.map((arg) => {
            if (Array.isArray(arg)) return `vector<int>${toCppLiteral(arg)}`;
            return toCppLiteral(arg);
        }).join(', ');

        if (tc.output === null) {
            mainBody += `
            {
                cout << "Test Case ${idx + 1}: RUNNING..." << endl;
                auto result = sol.solution(${args});
                cout << "Result: ";
                print(result);
                cout << endl;
            }
            `;
        } else {
            const expected = toCppLiteral(tc.output);
            if (Array.isArray(tc.output)) {
                mainBody += `
                {
                    vector<int> result = sol.solution(${args});
                    vector<int> expected = vector<int>${expected};
                    if (result == expected) {
                        cout << "Test Case ${idx + 1}: PASSED" << endl;
                        cout << "Expected: "; print(expected); cout << " Got: "; print(result); cout << endl;
                        passed++;
                    } else {
                        cout << "Test Case ${idx + 1}: FAILED" << endl;
                        cout << "Expected: "; print(expected); cout << " Got: "; print(result); cout << endl;
                    }
                }
                `;
            } else {
                mainBody += `
                {
                    auto result = sol.solution(${args});
                    auto expected = ${expected};
                    if (result == expected) {
                        cout << "Test Case ${idx + 1}: PASSED" << endl;
                        cout << "Expected: " << expected << " Got: " << result << endl;
                        passed++;
                    } else {
                        cout << "Test Case ${idx + 1}: FAILED" << endl;
                        cout << "Expected: " << expected << " Got: " << result << endl;
                    }
                }
                `;
            }
        }
    });

    if (testCases.length > 0 && testCases[0].output !== null) {
        mainBody += `
        if (passed == total) cout << "VERDICT: ACCEPTED" << endl;
        else cout << "VERDICT: WRONG ANSWER" << endl;
        `;
    } else {
        mainBody += 'cout << "VERDICT: CUSTOM RUN COMPLETE" << endl;';
    }

    return `
#include <iostream>
#include <vector>
#include <string>
#include <algorithm>
#include <map>
#include <unordered_map>
using namespace std;

template<typename T>
void print(T val) { cout << val; }
template<typename T>
void print(vector<T> val) {
    cout << "[";
    for(int i=0; i<val.size(); ++i) {
        if(i>0) cout << ",";
        print(val[i]);
    }
    cout << "]";
}

${userCode}

int main() {
    ${mainBody}
    return 0;
}
    `;
}

function generatePythonDriver(userCode, testCases) {
    const testCasesJson = JSON.stringify(testCases);
    return `
import json

${userCode}

def run_tests():
    test_cases = json.loads('''${testCasesJson}''')
    passed = 0
    total = len(test_cases)

    try:
        sol = Solution()
    except Exception:
        print("VERDICT: RUNTIME ERROR")
        print("Could not initialize Solution class")
        return

    for i, tc in enumerate(test_cases):
        inputs = tc['input']
        expected = tc.get('output')

        try:
            result = sol.solution(*inputs)

            if expected is None:
                print(f"Test Case {i+1}: CUSTOM")
                print(f"Result: {result}")
            else:
                if result == expected:
                    print(f"Test Case {i+1}: PASSED")
                    print(f"Expected: {expected}, Got: {result}")
                    passed += 1
                else:
                    print(f"Test Case {i+1}: FAILED")
                    print(f"Expected: {expected}, Got: {result}")
        except Exception as e:
            print(f"Test Case {i+1}: RUNTIME ERROR")
            print(e)

    if len(test_cases) > 0 and test_cases[0].get('output') is not None:
        if passed == total:
            print("VERDICT: ACCEPTED")
        else:
            print("VERDICT: WRONG ANSWER")
    else:
        print("VERDICT: CUSTOM RUN COMPLETE")

if __name__ == "__main__":
    run_tests()
`;
}

function toJavaLiteral(val) {
    if (val === null || val === undefined) return '0';
    if (Array.isArray(val)) {
        if (val.length === 0) return 'new int[]{}';
        if (typeof val[0] === 'string') {
            const elements = val.map(toJavaLiteral).join(', ');
            return `new String[]{${elements}}`;
        }
        const elements = val.map(toJavaLiteral).join(', ');
        return `new int[]{${elements}}`;
    }
    if (typeof val === 'string') return `"${val}"`;
    if (typeof val === 'boolean') return val ? 'true' : 'false';
    return val.toString();
}

function generateJavaDriver(userCode, testCases) {
    let mainBody = `
        Solution sol = new Solution();
        int passed = 0;
        int total = ${testCases.length};
    `;

    testCases.forEach((tc, idx) => {
        const args = tc.input.map(toJavaLiteral).join(', ');

        if (tc.output === null) {
            mainBody += `
           {
               System.out.println("Test Case ${idx + 1}: RUNNING...");
               try {
                    var result = sol.solution(${args});

                    if (result != null && result.getClass().isArray()) {
                        if (result instanceof int[]) System.out.println("Result: " + Arrays.toString((int[])result));
                        else if (result instanceof double[]) System.out.println("Result: " + Arrays.toString((double[])result));
                        else if (result instanceof boolean[]) System.out.println("Result: " + Arrays.toString((boolean[])result));
                        else System.out.println("Result: " + Arrays.deepToString((Object[])result));
                    } else {
                        System.out.println("Result: " + result);
                    }
               } catch(Exception e) {
                    System.out.println("Runtime Error: " + e.getMessage());
               }
           }
           `;
        } else {
            const expected = toJavaLiteral(tc.output);

            if (Array.isArray(tc.output)) {
                mainBody += `
               {
                   int[] result = sol.solution(${args});
                   int[] expected = ${expected};
                   if (Arrays.equals(result, expected)) {
                       System.out.println("Test Case ${idx + 1}: PASSED");
                       System.out.println("Expected: " + Arrays.toString(expected) + " Got: " + Arrays.toString(result));
                       passed++;
                   } else {
                       System.out.println("Test Case ${idx + 1}: FAILED");
                       System.out.println("Expected: " + Arrays.toString(expected) + " Got: " + Arrays.toString(result));
                   }
               }
               `;
            } else {
                let compareLogic = 'result == expected';
                if (typeof tc.output === 'string') compareLogic = 'result.equals(expected)';

                mainBody += `
               {
                   var result = sol.solution(${args});
                   var expected = ${expected};
                   if (${compareLogic}) {
                       System.out.println("Test Case ${idx + 1}: PASSED");
                       System.out.println("Expected: " + expected + " Got: " + result);
                       passed++;
                   } else {
                       System.out.println("Test Case ${idx + 1}: FAILED");
                       System.out.println("Expected: " + expected + " Got: " + result);
                   }
               }
               `;
            }
        }
    });

    if (testCases.length > 0 && testCases[0].output !== null) {
        mainBody += `
            if (passed == total) System.out.println("VERDICT: ACCEPTED");
            else System.out.println("VERDICT: WRONG ANSWER");
        `;
    } else {
        mainBody += 'System.out.println("VERDICT: CUSTOM RUN COMPLETE");';
    }

    return `
import java.util.*;
import java.io.*;

${userCode}

public class Main {
    public static void main(String[] args) {
        try {
            ${mainBody}
        } catch (Exception e) {
            System.out.println("VERDICT: RUNTIME ERROR");
            e.printStackTrace();
        }
    }
}
    `;
}

function generateJavaScriptDriver(userCode, testCases) {
    let mainBody = `
    const sol = solution;
    let passed = 0;
    const total = ${testCases.length};
    `;

    testCases.forEach((tc, idx) => {
        const args = tc.input.map((arg) => JSON.stringify(arg)).join(', ');

        if (tc.output === null) {
            mainBody += `
            try {
                console.log("Test Case ${idx + 1}: RUNNING...");
                const result = sol(${args});
                const printRes = (res) => {
                    if (Array.isArray(res)) return JSON.stringify(res);
                    return res;
                };
                console.log("Result: " + printRes(result));
            } catch (e) {
                console.log("Test Case ${idx + 1}: RUNTIME ERROR");
                console.log(e.toString());
            }
            `;
        } else {
            const expected = JSON.stringify(tc.output);
            mainBody += `
            try {
                const result = sol(${args});
                const expected = ${expected};
                const isEqual = (a, b) => JSON.stringify(a) === JSON.stringify(b);

                if (isEqual(result, expected)) {
                    console.log("Test Case ${idx + 1}: PASSED");
                    console.log("Expected: " + JSON.stringify(expected) + " Got: " + JSON.stringify(result));
                    passed++;
                } else {
                    console.log("Test Case ${idx + 1}: FAILED");
                    console.log("Expected: " + JSON.stringify(expected) + " Got: " + JSON.stringify(result));
                }
            } catch (e) {
                console.log("Test Case ${idx + 1}: RUNTIME ERROR");
                console.log(e.toString());
            }
            `;
        }
    });

    if (testCases.length > 0 && testCases[0].output !== null) {
        mainBody += `
        if (passed === total) console.log("VERDICT: ACCEPTED");
        else console.log("VERDICT: WRONG ANSWER");
        `;
    } else {
        mainBody += 'console.log("VERDICT: CUSTOM RUN COMPLETE");';
    }

    return `
${userCode}

(function() {
    ${mainBody}
})();
    `;
}

function generateDriver(language, userCode, testCases) {
    if (language === 'cpp') return generateCppDriver(userCode, testCases);
    if (language === 'python') return generatePythonDriver(userCode, testCases);
    if (language === 'java') return generateJavaDriver(userCode, testCases);
    if (language === 'javascript') return generateJavaScriptDriver(userCode, testCases);
    throw new Error(`Unsupported language: ${language}`);
}

module.exports = {
    generateDriver,
    generatePythonDriver
};

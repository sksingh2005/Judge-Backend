const references = {
    'Two Sum': `
class Solution:
    def solution(self, nums, target):
        seen = {}
        for i, num in enumerate(nums):
            complement = target - num
            if complement in seen:
                return [seen[complement], i]
            seen[num] = i
        return []
`,
    'Find the Missing Number': `
class Solution:
    def solution(self, nums):
        n = len(nums)
        expected = n * (n + 1) // 2
        actual = sum(nums)
        return expected - actual
`,
    'Group Anagrams': `
class Solution:
    def solution(self, strs):
        groups = {}
        for s in strs:
            key = "".join(sorted(s))
            if key not in groups:
                groups[key] = []
            groups[key].append(s)
        result = list(groups.values())
        for group in result:
            group.sort()
        result.sort(key=lambda x: (len(x), x[0] if x else ""))
        return result
`,
    'Longest Substring No Repeats': `
class Solution:
    def solution(self, s):
        used = {}
        max_len = 0
        left = 0
        for i, char in enumerate(s):
            if char in used and left <= used[char]:
                left = used[char] + 1
            else:
                max_len = max(max_len, i - left + 1)
            used[char] = i
        return max_len
`,
    'Merge k Sorted Lists': `
import heapq
class Solution:
    def solution(self, lists):
        merged = []
        for lst in lists:
            merged.extend(lst)
        merged.sort()
        return merged
`,
    'Reverse Linked List Group K': `
class Solution:
    def solution(self, head, k):
        if not head or k <= 1:
            return head

        result = []
        n = len(head)
        for i in range(0, n, k):
            chunk = head[i:i+k]
            if len(chunk) == k:
                chunk.reverse()
            result.extend(chunk)
        return result
`
};

module.exports = { references };

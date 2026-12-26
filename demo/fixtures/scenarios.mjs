// Original, non-private demonstration: select one of six equally likely tiles.
// Each [B,A] mask models "given B, what is the chance of A?".
export const scenarios = [
  ['Meet the six tiles', 'any tile', 'a tile numbered 1', '123456', '1'],
  ['Odd or even?', 'any tile', 'an odd number', '123456', '135'],
  ['The complement', 'any tile', 'a number other than 6', '123456', '12345'],
  ['Two named tiles', 'any tile', 'a 2 or a 5', '123456', '25'],
  ['Above a threshold', 'any tile', 'a number above 4', '123456', '56'],
  ['Restrict the room', 'a number below 5', 'an even number', '1234', '246'],
  ['Condition a die roll', 'an even number', 'a number at least 4', '246', '456'],
  ['Reverse the condition', 'a number at least 4', 'an even number', '456', '246'],
  ['Change the denominator', 'a number above 1', 'an even number', '23456', '246'],
  ['One outcome survives', 'a 1 or a 6', 'a number below 4', '16', '123'],
  ['No overlap', 'an odd number', 'an even number', '135', '246'],
  ['Certain after a clue', 'a number above 4', 'a number above 2', '56', '3456'],
  ['A nested event', 'a number below 6', 'a 2 or a 4', '12345', '24'],
  ['A prime-number clue', 'a prime number', 'an odd number', '235', '135'],
  ['A composite clue', 'a composite number', 'a number above 4', '46', '56'],
  ['A fair split', 'a number below 5', 'a number below 3', '1234', '12'],
  ['Same event twice', 'a multiple of 3', 'a multiple of 3', '36', '36'],
  ['A final comparison', 'a number above 1', 'a multiple of 3', '23456', '36']
]

using System.Collections;
using System.Globalization;

namespace MonteCarloSimulation.Core
{
    // A fixed list of amounts that compares and prints by its items, so a record holding one (RunYearDetail's
    // AnnuityIncomeEach) is equal to another run's with the same amounts and prints them in its ToString (which
    // EngineFingerprint hashes). Built once per timeline year, never per simulated year.
    internal sealed class AmountList : IReadOnlyList<double>, IEquatable<AmountList>
    {
        public static readonly AmountList Empty = new([]);

        private readonly double[] _items;

        public AmountList(double[] items) => _items = items;

        public double this[int index] => _items[index];
        public int Count => _items.Length;

        public IEnumerator<double> GetEnumerator() => ((IEnumerable<double>)_items).GetEnumerator();
        IEnumerator IEnumerable.GetEnumerator() => _items.GetEnumerator();

        public bool Equals(AmountList? other) => other is not null && _items.AsSpan().SequenceEqual(other._items);
        public override bool Equals(object? obj) => obj is AmountList other && Equals(other);

        public override int GetHashCode()
        {
            var hash = new HashCode();
            foreach (var item in _items) hash.Add(item);
            return hash.ToHashCode();
        }

        public override string ToString() => "[" + string.Join(", ", _items.Select(item => item.ToString("R", CultureInfo.InvariantCulture))) + "]";
    }
}

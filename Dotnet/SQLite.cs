using System;
using System.Collections.Generic;
using System.Data.SQLite;
using System.IO;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using System.Threading;
using NLog;

namespace VRCX
{
    public class SQLite
    {
        private static readonly Logger logger = LogManager.GetCurrentClassLogger();
        public static SQLite Instance;
        private readonly ReaderWriterLockSlim m_ConnectionLock;
        private SQLiteConnection m_Connection;
        private string m_DataSource = string.Empty;

        static SQLite()
        {
            Instance = new SQLite();
        }

        public SQLite()
        {
            m_ConnectionLock = new ReaderWriterLockSlim();
        }

        public void Init()
        {
#if LINUX
            Instance = this;
#endif
            var dataSource = Program.ConfigLocation;
            var jsonDataSource = VRCXStorage.Instance.Get("VRCX_DatabaseLocation");
            if (!string.IsNullOrEmpty(jsonDataSource))
                dataSource = jsonDataSource;

            m_DataSource = dataSource;
            m_Connection = new SQLiteConnection($"Data Source=\"{dataSource}\";Version=3;PRAGMA locking_mode=NORMAL;PRAGMA busy_timeout=5000;PRAGMA optimize=0x10002;", true);

            m_Connection.Open();

            try
            {
                using var walCommand = new SQLiteCommand("PRAGMA journal_mode=WAL;", m_Connection);
                walCommand.ExecuteNonQuery();
            }
            catch (SQLiteException e)
            {
                logger.Warn(e, "Failed to enable WAL");
            }
        }

        public void Exit()
        {
            m_Connection.Close();
            m_Connection.Dispose();
        }

        // for Electron
        public string ExecuteJson(string sql, IDictionary<string, object>? args = null)
        {
            var result = Execute(sql, args);
            return JsonSerializer.Serialize(result);
        }

        public object[][] Execute(string sql, IDictionary<string, object>? args = null)
        {
            m_ConnectionLock.EnterReadLock();
            try
            {
                using var command = new SQLiteCommand(sql, m_Connection);
                if (args != null)
                {
                    foreach (var arg in args)
                    {
                        command.Parameters.Add(new SQLiteParameter(arg.Key, arg.Value));
                    }
                }

                using var reader = command.ExecuteReader();
                var result = new List<object[]>();
                while (reader.Read())
                {
                    var values = new object[reader.FieldCount];
                    for (var i = 0; i < reader.FieldCount; i++)
                    {
                        values[i] = reader.GetValue(i);
                    }
                    result.Add(values);
                }
                return result.ToArray();
            }
            finally
            {
                m_ConnectionLock.ExitReadLock();
            }
        }

        public string ExecuteReadOnlyQueryJson(string sql, int maxRows = 500)
        {
            if (string.IsNullOrWhiteSpace(sql))
                throw new ArgumentException("Query cannot be empty.", nameof(sql));

            var query = sql.Trim();
            if (query.EndsWith(';'))
                query = query[..^1].TrimEnd();
            if (query.Contains(';'))
                throw new ArgumentException("Only one SQL statement can be executed at a time.", nameof(sql));

            var queryWithoutLeadingComments = Regex.Replace(
                query,
                @"\A(?:\s|--[^\r\n]*(?:\r?\n|\z)|/\*.*?\*/)*",
                string.Empty,
                RegexOptions.Singleline
            );
            if (!Regex.IsMatch(queryWithoutLeadingComments, @"\A(?:SELECT|WITH|EXPLAIN\s+QUERY\s+PLAN)\b", RegexOptions.IgnoreCase))
                throw new ArgumentException("Only read-only SELECT, WITH, and EXPLAIN QUERY PLAN statements are allowed.", nameof(sql));

            maxRows = Math.Clamp(maxRows, 1, 5000);
            m_ConnectionLock.EnterReadLock();
            try
            {
                using var connection = new SQLiteConnection($"Data Source=\"{m_DataSource}\";Version=3;Read Only=True;PRAGMA busy_timeout=5000;", true);
                connection.Open();
                using var command = new SQLiteCommand(query, connection);
                using var reader = command.ExecuteReader();

                var columns = new string[reader.FieldCount];
                for (var i = 0; i < reader.FieldCount; i++)
                    columns[i] = reader.GetName(i);

                var rows = new List<object?[]>();
                var truncated = false;
                while (reader.Read())
                {
                    if (rows.Count >= maxRows)
                    {
                        truncated = true;
                        break;
                    }

                    var values = new object?[reader.FieldCount];
                    for (var i = 0; i < reader.FieldCount; i++)
                    {
                        var value = reader.GetValue(i);
                        values[i] = value is DBNull ? null : value;
                    }
                    rows.Add(values);
                }

                return JsonSerializer.Serialize(new { columns, rows, truncated, maxRows });
            }
            finally
            {
                m_ConnectionLock.ExitReadLock();
            }
        }

        public int ExecuteNonQuery(string sql, IDictionary<string, object>? args = null)
        {
            var result = -1;
            m_ConnectionLock.EnterWriteLock();
            try
            {
                using var command = new SQLiteCommand(sql, m_Connection);
                if (args != null)
                {
                    foreach (var arg in args)
                    {
                        command.Parameters.Add(new SQLiteParameter(arg.Key, arg.Value));
                    }
                }
                result = command.ExecuteNonQuery();
            }
            finally
            {
                m_ConnectionLock.ExitWriteLock();
            }

            return result;
        }

        public long ExecuteInsert(string sql, IDictionary<string, object>? args = null)
        {
            m_ConnectionLock.EnterWriteLock();
            try
            {
                using var command = new SQLiteCommand(sql, m_Connection);
                if (args != null)
                {
                    foreach (var arg in args)
                    {
                        command.Parameters.Add(new SQLiteParameter(arg.Key, arg.Value));
                    }
                }

                return command.ExecuteNonQuery() > 0 ? m_Connection.LastInsertRowId : 0;
            }
            finally
            {
                m_ConnectionLock.ExitWriteLock();
            }
        }
    }
}
